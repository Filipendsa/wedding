export type WeddingServiceSlug = 'wedding-web' | 'wedding-photos';

export interface WeddingObservatoryErrorPayload {
  name?: string;
  message: string;
  stack?: string | null;
  severity?: 'info' | 'warning' | 'error';
  diagnosticCode?: string;
  meta?: Record<string, string | number | boolean | null>;
}

const DEFAULT_COLLECT_URL = 'https://yesode.com/api/observatory/collect';
const DEFAULT_YESODE_URL = 'https://yesode.com';

export function buildYesodePoweredByUrl(
  service: WeddingServiceSlug,
  placement: 'footer' | 'lobby' = 'footer'
): string {
  const base =
    (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_YESODE_URL) ||
    DEFAULT_YESODE_URL;
  const ref = `powered_by_${service.replace(/-/g, '_')}`;
  try {
    const url = new URL(base);
    url.searchParams.set('utm_source', service);
    url.searchParams.set('utm_medium', 'powered_by');
    url.searchParams.set('utm_campaign', placement);
    url.searchParams.set('ref', ref);
    return url.toString();
  } catch {
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}utm_source=${service}&utm_medium=powered_by&utm_campaign=${placement}&ref=${ref}`;
  }
}

function isObservatoryEnabled(): boolean {
  if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_OBSERVATORY_ENABLED === 'false') {
    return false;
  }
  return true;
}

function getCollectUrl(): string {
  if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_OBSERVATORY_COLLECT_URL) {
    return process.env.NEXT_PUBLIC_OBSERVATORY_COLLECT_URL;
  }
  return DEFAULT_COLLECT_URL;
}

export function sendObservatoryClientBeacon(
  service: WeddingServiceSlug,
  kind: 'pageview' | 'browser_error' | 'ux_diagnostic',
  route: string,
  error?: WeddingObservatoryErrorPayload
): void {
  if (!isObservatoryEnabled() || typeof window === 'undefined') return;
  try {
    const body = JSON.stringify({
      service,
      kind,
      route,
      referrer: document.referrer || null,
      environment: process.env.NODE_ENV === 'production' ? 'production' : 'development',
      release: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || null,
      ...(error ? { error } : {}),
    });

    if (body.length > 7800) return;

    const url = getCollectUrl();
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([body], { type: 'text/plain;charset=UTF-8' });
      if (navigator.sendBeacon(url, blob)) return;
    }

    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
      credentials: 'omit',
    }).catch(() => {});
  } catch {
    // Fail-safe: never impact guest experience
  }
}

export function classifyWeddingCameraError(err: unknown): WeddingObservatoryErrorPayload {
  const name = err instanceof Error ? err.name : 'CameraError';
  const message = err instanceof Error ? err.message : String(err || 'Camera access issue');
  const lower = `${name} ${message}`.toLowerCase();

  if (lower.includes('notallowed') || lower.includes('permission')) {
    return {
      name,
      message,
      severity: 'info',
      diagnosticCode: 'CAMERA_PERMISSION_DENIED',
    };
  }
  if (lower.includes('notfound') || lower.includes('device not found')) {
    return {
      name,
      message,
      severity: 'info',
      diagnosticCode: 'CAMERA_NOT_FOUND',
    };
  }
  return {
    name,
    message,
    stack: err instanceof Error ? err.stack || null : null,
    severity: 'warning',
    diagnosticCode: 'CAMERA_HARDWARE_FALLBACK',
  };
}

export function classifyWeddingStorageError(
  err: unknown,
  context: 'read' | 'write' | 'delete'
): WeddingObservatoryErrorPayload {
  const name = err instanceof Error ? err.name : 'StorageError';
  const message = err instanceof Error ? err.message : String(err || 'IndexedDB issue');
  const lower = `${name} ${message}`.toLowerCase();

  if (lower.includes('quotaexceeded')) {
    return {
      name,
      message,
      severity: 'warning',
      diagnosticCode: 'IDB_QUOTA_EXCEEDED',
      meta: { context },
    };
  }

  return {
    name,
    message,
    stack: err instanceof Error ? err.stack || null : null,
    severity: 'error',
    diagnosticCode: 'IDB_PERSISTENT_FAILURE',
    meta: { context },
  };
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export type WeddingHmacFailureCode =
  | 'hmac_secret_not_configured'
  | 'timestamp_expired'
  | 'invalid_nonce'
  | 'invalid_signature_format'
  | 'signature_mismatch';

export async function verifyObservatoryHmacHeadersDetailed(
  headers: Headers,
  secret: string | undefined
): Promise<{ ok: true } | { ok: false; code: WeddingHmacFailureCode }> {
  if (!secret || !secret.trim()) {
    return { ok: false, code: 'hmac_secret_not_configured' };
  }
  const tsRaw = headers.get('x-observatory-timestamp') || '';
  const nonce = headers.get('x-observatory-nonce') || '';
  const sigRaw = headers.get('x-observatory-signature') || '';
  const ts = Number.parseInt(tsRaw, 10);

  if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > 300) {
    return { ok: false, code: 'timestamp_expired' };
  }
  if (!/^[a-f0-9]{16,64}$/i.test(nonce)) {
    return { ok: false, code: 'invalid_nonce' };
  }

  const sigHex = sigRaw.startsWith('sha256=') ? sigRaw.slice(7).trim() : sigRaw.trim();
  if (!/^[a-f0-9]{64}$/i.test(sigHex)) {
    return { ok: false, code: 'invalid_signature_format' };
  }

  const encoder = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(secret.trim()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const mac = await globalThis.crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(`${ts}.${nonce}.`)
  );
  const expectedHex = Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  if (!timingSafeHexEqual(sigHex.toLowerCase(), expectedHex.toLowerCase())) {
    return { ok: false, code: 'signature_mismatch' };
  }
  return { ok: true };
}

export async function verifyObservatoryHmacHeaders(
  headers: Headers,
  secret: string | undefined
): Promise<boolean> {
  const res = await verifyObservatoryHmacHeadersDetailed(headers, secret);
  return res.ok;
}
