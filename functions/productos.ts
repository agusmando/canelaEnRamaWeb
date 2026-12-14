import type { Category, Product } from '../src/app/api/types';
import {
  absoluteUrl,
  breadcrumbJsonLd,
  DEFAULT_IMAGE,
  pageTitle,
  productPath,
  SITE_NAME,
  truncate,
} from '../src/app/lib/seo';
import { slugify } from '../src/app/lib/shop';
import { apiGet, asProductList, siteOrigin, type Env } from './_lib/api';
import { applySeo } from './_lib/injectSeo';

/**
 * GET /productos — sirve el index.html de la SPA con la metadata que corresponde
 * a la URL pedida, para crawlers y previews que no ejecutan JS:
 *
 *   /productos                      → catálogo (indexable)
 *   /productos?categoria=<slug>     → categoría, si es la única categoría y no hay
 *                                    otros filtros (indexable, canonical propia)
 *   cualquier otra combinación      → canonical a /productos + noindex, follow
 *
 * Refleja la misma regla que aplica la SPA en `src/app/pages/Catalog.tsx`.
 */

/** Parámetros que convierten la vista en una combinación de filtros (no indexable). */
const FILTER_PARAMS = ['q', 'etiqueta', 'marca', 'ofertas', 'local', 'min', 'max'];

const CATALOG_DESCRIPTION =
  'Catálogo de Canela en Rama: frutos secos, harinas, especias, cereales, productos sin TACC y más, por peso o en presentaciones. Envíos en el Gran Mendoza.';

const isHtml = (r: Response) => r.ok && (r.headers.get('Content-Type') ?? '').includes('text/html');

export const onRequestGet: PagesFunction<Env> = async ({ request, env, next }) => {
  let page = await next();
  if (page.status === 304) return page;
  if (!isHtml(page)) page = await env.ASSETS.fetch(new URL('/', request.url).toString());
  if (!isHtml(page)) return page;

  const origin = siteOrigin(env, request);
  const url = new URL(request.url);
  const catParam = url.searchParams.get('categoria');
  const catSlugs = catParam ? catParam.split(',').filter(Boolean) : [];
  const otherFilters = FILTER_PARAMS.some((k) => (url.searchParams.get(k) ?? '') !== '');

  const rawCats = await apiGet<Category[] | { content?: Category[] }>(
    env,
    '/category?active=true&detalle=true&paginate=false',
    3000,
  );
  const categories = (Array.isArray(rawCats) ? rawCats : (rawCats?.content ?? [])).filter((c) => c && c.name && c.active !== false);
  const single = catSlugs.length === 1 ? categories.find((c) => slugify(c.name) === catSlugs[0]) : undefined;
  const singleCat = single && !otherFilters ? single : null;
  const hasFilters = !!(catSlugs.length || otherFilters);

  const canonical = singleCat ? `${origin}/productos?categoria=${catSlugs[0]}` : `${origin}/productos`;
  const jsonLd: Record<string, unknown>[] = [
    breadcrumbJsonLd([
      { name: 'Inicio', path: '/' },
      { name: 'Productos', path: '/productos' },
      ...(singleCat ? [{ name: singleCat.name, path: `/productos?categoria=${catSlugs[0]}` }] : []),
    ]),
  ];

  let title = pageTitle('Productos');
  let description = CATALOG_DESCRIPTION;
  let robots: string | undefined;

  if (singleCat) {
    title = pageTitle(singleCat.name);
    description = singleCat.description
      ? truncate(singleCat.description)
      : `${singleCat.name} en Canela en Rama, almacén natural en Godoy Cruz, Mendoza. Comprá online con envío en el Gran Mendoza o retiro en el local.`;
    jsonLd.push({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: singleCat.name,
      description,
      url: canonical,
      isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: absoluteUrl('/', origin) },
    });

    // ItemList con los primeros productos de la categoría (si la API responde).
    const result = await apiGet<Product[] | { content?: Product[] }>(
      env,
      `/catalog?categoria=${encodeURIComponent(catSlugs[0])}&page=1&amountPerPage=10`,
      2500,
    );
    const items = asProductList(result)
      .filter((p) => p && p.id && p.active !== false)
      .slice(0, 10)
      .map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: p.name,
        url: absoluteUrl(productPath(p.id), origin),
      }));
    if (items.length) {
      jsonLd.push({
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: `${singleCat.name} en Canela en Rama`,
        numberOfItems: items.length,
        itemListElement: items,
      });
    }
  } else if (hasFilters) {
    robots = 'noindex, follow';
  }

  return applySeo(page, {
    title,
    description,
    url: canonical,
    image: absoluteUrl(DEFAULT_IMAGE, origin),
    robots,
    jsonLd,
  });
};
