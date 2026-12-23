import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { MessageCircle, PackageSearch, XCircle } from 'lucide-react';
import { useCancelGuestOrderMutation, useTrackShipmentQuery } from '../api/shopApi';
import { getErrorMessage } from '../api/client';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { EmptyState, ErrorState } from '../components/States';
import { ShipmentDetails } from '../components/ShipmentTracking';
import { normalizeTrackingCode } from '../lib/shipments';
import { orderNumber } from '../lib/orders';
import { whatsappLink } from '../lib/contact';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { ActionButton } from '../components/ActionButton';
import { showError, showSuccess } from '../lib/notifications';

/** Seguimiento público de envíos: `/seguimiento` y `/seguimiento/:code`. */
export default function Tracking() {
  const params = useParams();
  const code = normalizeTrackingCode(params.code ?? '');
  // Las URLs con código son thin/duplicadas: solo indexa la página del formulario.
  useDocumentTitle('Seguimiento de envío', {
    description: 'Seguí tu pedido de Canela en Rama: ingresá el código de seguimiento para ver el estado del envío en el Gran Mendoza.',
    noindex: !!code,
  });
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [input, setInput] = useState(code);
  useEffect(() => {
    setInput(code);
  }, [code]);

  const { data, isFetching, error, refetch } = useTrackShipmentQuery(code, { skip: !code });
  const [cancelGuestOrder, { isLoading: cancelling }] = useCancelGuestOrderMutation();
  // El mail de confirmación del invitado enlaza con ?cancelar=1: se le pide confirmar directo.
  const cancelAsked = useRef(false);
  const wantsCancel = searchParams.get('cancelar') === '1';

  const doCancel = async () => {
    if (!data?.trackingCode) return;
    if (!window.confirm('¿Seguro que querés cancelar este pedido?')) return;
    try {
      await cancelGuestOrder(data.trackingCode).unwrap();
      showSuccess('Pedido cancelado.');
      refetch();
    } catch (e) {
      showError(e);
    }
  };

  useEffect(() => {
    if (!wantsCancel || cancelAsked.current || !data?.canCancel || !data.trackingCode) return;
    cancelAsked.current = true;
    if (!window.confirm('¿Seguro que querés cancelar este pedido?')) return;
    cancelGuestOrder(data.trackingCode)
      .unwrap()
      .then(() => {
        showSuccess('Pedido cancelado.');
        refetch();
      })
      .catch((e) => showError(e));
  }, [wantsCancel, data, cancelGuestOrder, refetch]);
  const status = (error as { status?: number } | undefined)?.status;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = normalizeTrackingCode(input);
    if (!next) return;
    if (next === code) refetch();
    else navigate(`/seguimiento/${encodeURIComponent(next)}`);
  };

  return (
    <div className="container-page">
      <Breadcrumbs items={[{ label: 'Seguimiento de envío' }]} />
      <div className="max-w-3xl">
        <h1 className="text-3xl font-semibold text-ink-800 sm:text-4xl">Seguí tu envío</h1>
        <p className="mt-3 text-ink-600 sm:text-lg">Ingresá el código de seguimiento que te enviamos (por ejemplo, CER-7X4K9P2Q).</p>

        <form onSubmit={submit} className="mt-6 flex flex-col gap-3 sm:flex-row" role="search" aria-label="Buscar envío">
          <label htmlFor="tracking-code" className="sr-only">
            Código de seguimiento
          </label>
          <div className="relative flex-1">
            <PackageSearch className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-ink-400" aria-hidden />
            <input
              id="tracking-code"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Código de seguimiento"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={40}
              className="field h-12 pl-11 font-mono text-[17px] tracking-wide uppercase placeholder:font-sans placeholder:tracking-normal placeholder:normal-case"
            />
          </div>
          <ActionButton
            type="submit"
            loading={isFetching}
            loadingLabel="Buscando…"
            disabled={!normalizeTrackingCode(input)}
            className="btn-primary h-12 px-6"
          >
            Buscar
          </ActionButton>
        </form>
      </div>

      <div className="mt-8" aria-live="polite">
        {!code ? (
          <p className="text-sm text-ink-500">
            ¿Hiciste un pedido con tu cuenta? También podés ver el seguimiento desde{' '}
            <Link to="/mi-cuenta/pedidos" className="font-medium text-brand-500 hover:underline">
              Mis pedidos
            </Link>
            .
          </p>
        ) : isFetching && !data ? (
          <div className="skeleton h-72 rounded-xl" aria-label="Buscando envío" />
        ) : error ? (
          status === 404 ? (
            <EmptyState
              icon={<PackageSearch className="size-7" />}
              title="No encontramos un envío con ese código"
              className="rounded-xl border border-ink-200"
              action={
                <a href={whatsappLink(`Hola! No encuentro mi envío con el código ${code}`)} target="_blank" rel="noreferrer" className="btn-outline min-h-11 px-5 py-2 text-center whitespace-normal">
                  <MessageCircle className="size-4" /> Consultanos por WhatsApp
                </a>
              }
            >
              Revisá que esté bien escrito (letras y números, con el guion). Si el problema sigue, escribinos.
            </EmptyState>
          ) : (
            <ErrorState message={getErrorMessage(error)} onRetry={refetch} />
          )
        ) : data ? (
          <div className="space-y-3">
            <p className="text-sm text-ink-500">Pedido {orderNumber(data.orderId)}</p>
            <ShipmentDetails data={data} title="Estado del envío" />
            {data.canCancel && (
              <div className="flex flex-col gap-3 rounded-xl border border-ink-200 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <p className="text-sm text-ink-600">
                  ¿Te arrepentiste? Todavía podés cancelar el pedido: apenas el local empiece a prepararlo ya no se va a poder cancelar solo.
                </p>
                <ActionButton
                  onClick={doCancel}
                  loading={cancelling}
                  loadingLabel="Cancelando…"
                  className="btn-ghost h-10 shrink-0 px-4 text-sm text-brand-600 hover:bg-brand-50 hover:text-brand-700"
                >
                  <XCircle className="size-4" /> Cancelar pedido
                </ActionButton>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
