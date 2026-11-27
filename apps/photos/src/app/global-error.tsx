'use client';

import { useEffect } from 'react';
import { sendObservatoryClientBeacon } from '@wending/utils';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    sendObservatoryClientBeacon('wedding-photos', 'browser_error', window.location.pathname || '/photos', {
      name: error.name || 'NextGlobalError',
      message: error.message || 'Render error in Wedding Photos',
      stack: error.stack || null,
      severity: 'error',
      meta: { digest: error.digest || null },
    });
  }, [error]);

  return (
    <html lang="pt-BR">
      <body style={{ fontFamily: 'sans-serif', padding: '2rem', textAlign: 'center', background: '#FBF9F5', color: '#2C2623' }}>
        <h2>Ops! Problema no Photo Booth.</h2>
        <p>Tente recarregar para continuar tirando suas fotos.</p>
        <button
          onClick={() => reset()}
          style={{ padding: '0.6rem 1.2rem', borderRadius: '8px', border: 'none', background: '#363D28', color: '#fff', cursor: 'pointer' }}
        >
          Recarregar
        </button>
      </body>
    </html>
  );
}
