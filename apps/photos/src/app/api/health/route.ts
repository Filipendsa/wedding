import { NextRequest, NextResponse } from 'next/server';
import { verifyObservatoryHmacHeadersDetailed } from '@wending/utils';

export async function GET(request: NextRequest) {
  const hasSignature = request.headers.has('x-observatory-signature');

  if (hasSignature) {
    const auth = await verifyObservatoryHmacHeadersDetailed(
      request.headers,
      process.env.OBSERVATORY_SERVICE_SECRET_PHOTOS || process.env.OBSERVATORY_SERVICE_SECRET
    );
    if (!auth.ok) {
      return NextResponse.json(
        { status: 'error', code: auth.code, error: 'Unauthorized' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      {
        status: 'online',
        service: 'wedding-photos',
        db: { status: 'not_applicable' },
        storage: { status: 'not_applicable' },
        operatingMode: 'active',
        releaseVersion: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || null,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    {
      status: 'ok',
      timestamp: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
