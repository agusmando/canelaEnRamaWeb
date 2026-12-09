import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { ArrowRight, Clock, ImageOff, Search, SearchX, X } from 'lucide-react';
import { useLazyCatalogSearchQuery, useCategoriesQuery } from '../api/shopApi';
import { cardPrice, LOCAL_LABEL, localKind, normalize, productImages, searchWords, stem, slugify } from '../lib/shop';
import { cn, formatCurrency } from '../lib/utils';
import { cld } from '../lib/cloudinary';

/** Resalta en `text` el comienzo de cada palabra que coincide con lo buscado (sin distinguir mayúsculas ni tildes). */
function Highlight({ text, term }: { text: string; term: string }) {
  const words = searchWords(term);
  const chars = [...text];
  const norm = chars.map((c) => normalize(c)).join('');
  // Cada carácter tiene que normalizar a uno solo para ubicar las posiciones
  if (!words.length || norm.length !== chars.length) return <>{text}</>;
  const marked = new Array<boolean>(chars.length).fill(false);
  for (const m of norm.matchAll(/[a-z0-9]+/g)) {
    const token = m[0];
    let len = 0;
    for (const w of words) {
      if (token.startsWith(w)) len = Math.max(len, w.length);
      else if (stem(token).startsWith(stem(w))) len = Math.max(len, Math.min(stem(w).length, token.length));
    }
    for (let i = 0; i < len; i++) marked[m.index! + i] = true;
  }
  const parts: { text: string; mark: boolean }[] = [];
  chars.forEach((c, i) => {
    const last = parts[parts.length - 1];
    if (last && last.mark === marked[i]) last.text += c;
    else parts.push({ text: c, mark: marked[i] });
  });
  return (
    <>
      {parts.map((p, i) =>
        p.mark ? (
          <mark key={i} className="rounded-sm bg-brand-100 px-px font-semibold text-brand-700">
            {p.text}
          </mark>
        ) : (
          p.text
        ),
      )}
    </>
  );
}

const isTyping = (el: Element | null) =>
  !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el as HTMLElement).isContentEditable);

const RECENT_KEY = 'cer_search_recent';
const RECENT_MAX = 6;

function readRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string').slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

/** Buscador del header con sugerencias instantáneas sobre el catálogo. */
export function SearchBox({ className, onDone, shortcut = false }: { className?: string; onDone?: () => void; shortcut?: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  // Las sugerencias las resuelve el servidor (`GET /catalog?q=`): no hace
  // falta bajar el catálogo completo para buscar.
  const [searchCatalog, { data: searchData, isFetching: catalogFetching }] = useLazyCatalogSearchQuery();
  const { data: categories } = useCategoriesQuery();
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState(() => new URLSearchParams(location.search).get('q') ?? '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [recent, setRecent] = useState<string[]>(readRecent);
  const boxRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  // Si se navega a otra búsqueda (o se borran los filtros), reflejarla.
  useEffect(() => {
    setQ(location.pathname === '/productos' ? new URLSearchParams(location.search).get('q') ?? '' : '');
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  // Atajos para enfocar el buscador: "/" (escritorio) y Ctrl/⌘+K (donde sea)
  useEffect(() => {
    if (!shortcut) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey) && !e.altKey) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        return;
      }
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || isTyping(document.activeElement)) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shortcut]);

  const remember = (term: string) => {
    const t = term.trim();
    if (t.length < 2) return;
    setRecent((prev) => {
      const next = [t, ...prev.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, RECENT_MAX);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        /* sin storage: las recientes solo duran la sesión */
      }
      return next;
    });
  };

  const term = q.trim();
  const searching = normalize(term).length >= 2;

  // Debounce para no pegarle a la API en cada tecla.
  const [debounced, setDebounced] = useState(term);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(term), 250);
    return () => window.clearTimeout(t);
  }, [term]);

  useEffect(() => {
    if (normalize(debounced).length >= 2) {
      searchCatalog({ q: debounced, amountPerPage: 6, orden: 'relevancia' });
    }
  }, [debounced, searchCatalog]);

  const results = useMemo(() => {
    if (normalize(debounced).length < 2) return [];
    // Mientras llega la respuesta del término actual se muestran los
    // resultados del anterior (stale-while-revalidate).
    return searchData?.content ?? [];
  }, [debounced, searchData]);

  const submit = (e?: React.FormEvent, all = false) => {
    e?.preventDefault();
    if (!all && open && active >= 0 && results[active]) {
      remember(q);
      navigate(`/producto/${results[active].id}`);
    } else {
      const term = q.trim();
      if (term) remember(term);
      navigate(term ? `/productos?q=${encodeURIComponent(term)}` : '/productos');
    }
    setOpen(false);
    onDone?.();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (!open && q) setQ('');
      setOpen(false);
      return;
    }
    if (!open || !results.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i <= 0 ? results.length - 1 : i - 1));
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const clear = () => {
    setQ('');
    setActive(-1);
    setOpen(true);
    inputRef.current?.focus();
  };

  // "settled": el servidor ya respondió por el término actual (o falló).
  const settled = normalize(debounced).length >= 2 && debounced === term && !catalogFetching;
  // Con resultados (aunque sean del término anterior) se siguen mostrando;
  // "Buscando…" solo cuando no hay nada que listar todavía.
  const showResults = open && searching && (results.length > 0 || settled);
  const showLoading = open && searching && !results.length && !settled;
  const showCategories = open && !term && (categories?.length ?? 0) > 0;

  return (
    <div ref={boxRef} className={cn('relative', className)}>
      <form role="search" onSubmit={submit} className="group relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-ink-400 transition-colors group-focus-within:text-brand-500"
        />
        <input
          ref={inputRef}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Buscá productos, marcas o categorías"
          aria-label="Buscar productos"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showResults && results.length > 0}
          aria-controls={listId}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          className={cn(
            'h-11 w-full rounded-full border border-ink-200 bg-ink-50 pl-11 text-base text-ink-800 transition-[background-color,border-color,box-shadow] md:text-[15px]',
            'placeholder:text-ink-400 hover:border-ink-300 hover:bg-white',
            'focus:border-brand-400 focus:bg-white focus:shadow-[0_0_0_4px_rgb(204_59_29/0.12)] focus:outline-none',
            '[&::-webkit-search-cancel-button]:hidden',
            q ? 'pr-11' : shortcut ? 'pr-12' : 'pr-4',
          )}
        />
        {q ? (
          <button
            type="button"
            onClick={clear}
            aria-label="Borrar búsqueda"
            className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700"
          >
            <X className="size-4" />
          </button>
        ) : (
          shortcut && (
            <kbd
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 rounded-md border border-ink-200 bg-white px-1.5 font-sans text-xs text-ink-400 transition-opacity group-focus-within:opacity-0"
            >
              /
            </kbd>
          )
        )}
      </form>

      {(showResults || showLoading || showCategories) && (
        <div
          className="absolute inset-x-0 top-full z-50 mt-2 max-h-[min(70vh,28rem)] overflow-y-auto overscroll-contain rounded-2xl border border-ink-200 bg-white py-1.5 shadow-lift animate-fade-in"
        >
          {showCategories ? (
            <div className="px-4 py-3">
              {recent.length > 0 && (
                <div className="pb-3">
                  <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-ink-400 uppercase">
                    <Clock className="size-3.5" /> Búsquedas recientes
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {recent.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setQ(r);
                          setActive(-1);
                          inputRef.current?.focus();
                        }}
                        className="rounded-full border border-ink-200 px-3 py-1.5 text-sm text-ink-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-600"
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <p className="text-xs font-semibold tracking-wide text-ink-400 uppercase">Explorá por categoría</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {categories!.slice(0, 8).map((c) => (
                  <Link
                    key={c.id}
                    to={`/productos?categoria=${slugify(c.name)}`}
                    onClick={() => {
                      setOpen(false);
                      onDone?.();
                    }}
                    className="rounded-full border border-ink-200 px-3 py-1.5 text-sm text-ink-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-600"
                  >
                    {c.name}
                  </Link>
                ))}
              </div>
            </div>
          ) : showLoading ? (
            <p className="px-4 py-6 text-center text-sm text-ink-500">Buscando…</p>
          ) : results.length === 0 ? (
            <div className="flex flex-col items-center px-4 py-6 text-center">
              <SearchX className="size-7 text-ink-300" />
              <p className="mt-2 text-sm text-ink-700">
                No encontramos productos para <span className="font-semibold break-all">“{term}”</span>
              </p>
              <p className="mt-1 text-xs text-ink-500">Probá con otra palabra o revisá la ortografía.</p>
            </div>
          ) : (
            <>
              <p className="px-4 pt-1.5 pb-1 text-xs font-semibold tracking-wide text-ink-400 uppercase">Productos</p>
              <ul id={listId} role="listbox" aria-label="Sugerencias">
                {results.map((p, i) => {
                  const info = cardPrice(p);
                  const img = productImages(p)[0];
                  return (
                    <li key={p.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
                      <Link
                        to={`/producto/${p.id}`}
                        onClick={() => {
                          remember(q);
                          setOpen(false);
                          onDone?.();
                        }}
                        onMouseEnter={() => setActive(i)}
                        className={cn('mx-1.5 flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors', i === active && 'bg-brand-50')}
                      >
                        <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-ink-100 text-ink-300">
                          {img ? <img src={cld(img, { w: 96, h: 96, crop: 'fit' })} alt="" width={44} height={44} loading="lazy" decoding="async" className="size-full object-contain" /> : <ImageOff className="size-5" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-ink-800">
                            <Highlight text={p.name} term={term} />
                          </span>
                          <span className="block truncate text-xs text-ink-500">
                            {[p.Category?.name, localKind(p) === 'all' ? LOCAL_LABEL : p.Brand?.name].filter(Boolean).join(' · ')}
                          </span>
                        </span>
                        {info && (
                          <span className="shrink-0 text-right text-sm font-semibold text-ink-800 tabular-nums">
                            {formatCurrency(info.price)}
                            <span className="block text-xs font-normal text-ink-500">x {info.unitLabel}</span>
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {showResults && (
            <button
              type="button"
              onClick={() => submit(undefined, true)}
              className="mt-1 flex w-full items-center gap-2 border-t border-ink-100 px-4 pt-3 pb-2 text-left text-sm font-medium text-brand-500 hover:text-brand-600"
            >
              <Search className="size-4 shrink-0" />
              <span className="min-w-0 truncate">Ver todos los resultados para “{term}”</span>
              <ArrowRight className="ml-auto size-4 shrink-0" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
