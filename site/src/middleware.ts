import type { NextRequest } from 'next/server';

// TEMPORARY TAKEDOWN (2026-12-14): every address on this site answers 404.
// To bring the site back: delete this file and set TAKEDOWN to false in next.config.ts.
export function middleware(_req: NextRequest) {
  return new Response(
    '<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>404</title>' +
      '<body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0">' +
      '<div style="text-align:center"><h1 style="font-size:4rem;margin:0">404</h1><p>This page could not be found.</p></div></body>',
    { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } },
  );
}

export const config = { matcher: '/:path*' };
