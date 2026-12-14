import { withSecurityHeaders, type Env } from './_lib/api';

/**
 * GET /* — las rutas que no son archivos estáticos ni Functions específicas.
 *
 * Las rutas conocidas de la SPA pasan a `next()` (Pages sirve index.html, 200).
 * Cualquier otra ruta devuelve el mismo index.html pero con status 404 real:
 * la app renderiza "Página no encontrada" y Google no indexa URLs muertas.
 *
 * `_routes.json` excluye assets, fonts, sw.js, robots.txt, etc.: esta Function
 * solo corre para rutas con pinta de página.
 */

const KNOWN_PATHS = [
  /^\/$/,
  /^\/productos$/,
  /^\/producto\/\d+$/,
  /^\/ofertas$/,
  /^\/favoritos$/,
  /^\/carrito$/,
  /^\/contacto$/,
  /^\/envios$/,
  /^\/seguimiento$/,
  /^\/seguimiento\/[^/]+$/,
  /^\/login$/,
  /^\/registro$/,
  /^\/recuperar$/,
  /^\/auth\/reset-password$/,
  /^\/auth\/verify-email$/,
  /^\/auth\/callback\/google$/,
  /^\/mi-cuenta$/,
  /^\/mi-cuenta\/domicilio$/,
  /^\/mi-cuenta\/pedidos$/,
  /^\/mi-cuenta\/pedidos\/[^/]+$/,
];

export const onRequest: PagesFunction<Env> = async ({ request, env, next }) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') return next();

  let path = '/';
  try {
    path = decodeURIComponent(new URL(request.url).pathname).replace(/\/+$/, '') || '/';
  } catch {
    return next();
  }
  if (KNOWN_PATHS.some((re) => re.test(path))) return next();

  // 404 real: el body es index.html para que la SPA muestre su página de error.
  const page = await env.ASSETS.fetch(new URL('/', request.url).toString());
  const headers = withSecurityHeaders(new Headers(page.headers));
  headers.delete('ETag');
  headers.delete('Last-Modified');
  headers.delete('Content-Length');
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  return new Response(request.method === 'HEAD' ? null : page.body, { status: 404, headers });
};
