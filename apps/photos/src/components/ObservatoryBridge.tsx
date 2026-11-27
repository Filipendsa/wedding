'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { sendObservatoryClientBeacon } from '@wending/utils';

let globalListenersAttached = false;

export function ObservatoryBridge({ service }: { service: 'wedding-web' | 'wedding-photos' }) {
  const pathname = usePathname();

  useEffect(() => {
    const route = `/photos${pathname === '/' ? '' : pathname}${window.location.search || ''}`;
    sendObservatoryClientBeacon(service, 'pageview', route);
  }, [pathname, service]);

  useEffect(() => {
    if (globalListenersAttached) return;
    globalListenersAttached = true;

    const onError = (event: ErrorEvent) => {
      sendObservatoryClientBeacon(service, 'browser_error', window.location.pathname || '/photos', {
        name: event.error?.name || 'WindowError',
        message: event.message || 'Unhandled window error',
        stack: event.error?.stack || null,
        severity: 'error',
      });
    };

    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason as { name?: string; message?: string; stack?: string } | undefined;
      sendObservatoryClientBeacon(service, 'browser_error', window.location.pathname || '/photos', {
        name: reason?.name || 'UnhandledRejection',
        message: reason?.message || String(reason || 'Unhandled rejection'),
        stack: reason?.stack || null,
        severity: 'error',
      });
    };

    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      globalListenersAttached = false;
    };
  }, [service]);

  return null;
}
