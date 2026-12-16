import { siteOrigin, withSecurityHeaders, type Env } from './_lib/api';

/**
 * GET /robots.txt — reglas fijas + `Sitemap:` con el origen público real
 * (SITE_URL o el del request), para que nunca quede apuntando a *.pages.dev.
 */
const RULES = [
  'User-agent: *',
  'Allow: /',
  'Disallow: /mi-cuenta',
  'Disallow: /carrito',
  'Disallow: /auth',
  'Disallow: /login',
  'Disallow: /registro',
  'Disallow: /recuperar',
  'Disallow: /favoritos',
];

const body = (origin: string) => [...RULES, '', `Sitemap: ${origin}/sitemap.xml`, ''].join('\n');

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  return new Response(body(siteOrigin(env, request)), {
    headers: withSecurityHeaders(
      new Headers({
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
        'X-Content-Type-Options': 'nosniff',
      }),
    ),
  });
};

export const onRequestHead: PagesFunction<Env> = async (ctx) => {
  const res = await onRequestGet(ctx);
  return new Response(null, { status: res.status, headers: res.headers });
};
