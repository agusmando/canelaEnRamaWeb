import type { Product } from '../../src/app/api/types';
import { breadcrumbJsonLd, productBreadcrumb, productSeo } from '../../src/app/lib/seo';
import { apiGet, siteOrigin, withSecurityHeaders, type Env } from '../_lib/api';
import { applySeo } from '../_lib/injectSeo';

/**
 * GET /producto/:id — sirve el index.html de la SPA con title, description, canonical,
 * Open Graph, Twitter y JSON-LD del producto ya escritos, para los crawlers y previews
 * de links que no ejecutan JS (WhatsApp, Facebook, Instagram…). La SPA arranca igual.
 * Si el id no es válido o la API falla/tarda más de 2 s, devuelve la página sin tocar
 * (id inválido: con status 404 real).
 */

const isHtml = (r: Response) => r.ok && (r.headers.get('Content-Type') ?? '').includes('text/html');

/** index.html de la SPA con status 404 (la app renderiza "producto no encontrado"). */
async function notFound(env: Env, request: Request): Promise<Response> {
  const page = await env.ASSETS.fetch(new URL('/', request.url).toString());
  if (!isHtml(page)) return new Response('Not Found', { status: 404 });
  const headers = withSecurityHeaders(new Headers(page.headers));
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  return new Response(page.body, { status: 404, headers });
}

export const onRequestGet: PagesFunction<Env, 'id'> = async ({ request, env, params, next }) => {
  const id = String(params.id ?? '');
  if (!/^\d+$/.test(id)) return notFound(env, request);

  // index.html de la SPA: Pages lo sirve como fallback de /producto/:id.
  let page = await next();
  if (page.status === 304) return page;
  if (!isHtml(page)) page = await env.ASSETS.fetch(new URL('/', request.url).toString());
  if (!isHtml(page)) return page;

  const product = await apiGet<Product>(env, `/product/${id}`, 2000);
  const origin = siteOrigin(env, request);
  if (!product?.id || product.active === false) {
    // Producto inexistente o dado de baja: 404 real para no indexar URLs muertas.
    const headers = withSecurityHeaders(new Headers(page.headers));
    headers.delete('ETag');
    headers.delete('Last-Modified');
    headers.delete('Content-Length');
    return new Response(page.body, { status: 404, headers });
  }

  const seo = productSeo(product, origin);
  return applySeo(
    page,
    {
      title: seo.title,
      description: seo.description,
      url: seo.url,
      image: seo.image,
      type: 'product',
      price: seo.price,
      jsonLd: [seo.jsonLd, breadcrumbJsonLd(productBreadcrumb(product, origin))],
    },
    'public, max-age=0, s-maxage=300, must-revalidate',
  );
};
