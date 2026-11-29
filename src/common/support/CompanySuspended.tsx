import { useContext, useState } from 'react';
import { Link } from 'react-router-dom';
import { LifeBuoy, LogOut, PauseCircle, RefreshCw } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../hooks';
import { SocketContext } from '../../context/socketContextValue';
import { errorMessage, toApiError } from '../../services/api/errors';
import { getCurrentDistributor } from '../../services/api/distributors';
import { queryClient } from '../../services/queries/queryClient';
import { companyReactivated } from '../../store/auth';
import { startLogOut } from '../../store/auth/thunks';
import { Button, EmptyState } from '../components/ui';

/** Lo que dice el panel cuando la plataforma suspendió la empresa del admin. */
export const COMPANY_SUSPENDED_TITLE = 'Tu empresa está suspendida';
export const COMPANY_SUSPENDED_TEXT = 'Escribile a OrixTech';

type Recheck = { kind: 'idle' } | { kind: 'checking' } | { kind: 'still' } | { kind: 'error'; message: string };

/**
 * «Volver a comprobar»: hace un pedido liviano de la empresa (`GET /distributor/current`) y sólo si la API lo responde se
 * levanta el bloqueo, se piden los datos de nuevo y se reintenta el socket. Un 403 `COMPANY_SUSPENDED` deja el aviso; otro
 * error se muestra y el bloqueo también queda.
 */
const useRecheck = () => {
  const dispatch = useAppDispatch();
  const socket = useContext(SocketContext);
  const [state, setState] = useState<Recheck>({ kind: 'idle' });

  const run = () => {
    setState({ kind: 'checking' });
    getCurrentDistributor().then(
      () => {
        setState({ kind: 'idle' });
        dispatch(companyReactivated());
        void queryClient.invalidateQueries();
        socket?.reconnect();
      },
      (error: unknown) => {
        const apiError = toApiError(error);
        setState(apiError.companySuspended ? { kind: 'still' } : { kind: 'error', message: errorMessage(apiError) });
      },
    );
  };
  return { state, run };
};

const RecheckStatus = ({ state }: { state: Recheck }) => {
  const text =
    state.kind === 'checking'
      ? 'Verificando…'
      : state.kind === 'still'
        ? 'Tu empresa sigue suspendida. Escribile a OrixTech.'
        : state.kind === 'error'
          ? state.message
          : null;
  return text ? (
    <p role="status" className="w-full text-center text-sm">
      {text}
    </p>
  ) : null;
};

/**
 * La pantalla de una empresa suspendida: reemplaza al panel (todo lo demás respondería 403) y deja a mano el chat con la
 * plataforma, que sigue andando. No cierra la sesión ni muestra errores sueltos.
 */
export const CompanySuspended = () => {
  const dispatch = useAppDispatch();
  const recheck = useRecheck();
  return (
    <main className="grid min-h-screen place-items-center bg-bg px-4 py-10 text-ink">
      <div role="alert" className="w-full max-w-md rounded-xl border border-outline bg-surface shadow-sm">
        <EmptyState
          icon={PauseCircle}
          title={COMPANY_SUSPENDED_TITLE}
          description={`${COMPANY_SUSPENDED_TEXT}: la plataforma pausó el acceso de tu empresa. Por el chat con la plataforma te ayudan a reactivarla.`}
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link
                to="/support"
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <LifeBuoy aria-hidden="true" className="h-4 w-4" />
                Chat con la plataforma
              </Link>
              <Button
                variant="secondary"
                icon={<RefreshCw />}
                onClick={recheck.run}
                loading={recheck.state.kind === 'checking'}
              >
                Volver a comprobar
              </Button>
              <RecheckStatus state={recheck.state} />
              <Button variant="ghost" icon={<LogOut />} onClick={() => void dispatch(startLogOut())}>
                Cerrar sesión
              </Button>
            </div>
          }
        />
      </div>
    </main>
  );
};

/** Aviso fijo arriba en lo que sigue andando con la empresa suspendida (el chat de ayuda). */
export const CompanySuspendedBanner = () => {
  const suspended = useAppSelector((state) => state.auth.companySuspended && state.auth.role === 'admin');
  const recheck = useRecheck();
  if (!suspended) return null;
  return (
    <div
      role="region"
      aria-label="Empresa suspendida"
      className="border-b border-danger/30 bg-danger-soft px-3 py-2 text-[13px] text-danger sm:px-6 lg:px-7"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <PauseCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
        <p className="min-w-0 flex-1 leading-snug">
          <span className="font-semibold">{COMPANY_SUSPENDED_TITLE}.</span> {COMPANY_SUSPENDED_TEXT}.
        </p>
        <Button
          size="sm"
          variant="secondary"
          icon={<RefreshCw />}
          onClick={recheck.run}
          loading={recheck.state.kind === 'checking'}
        >
          Volver a comprobar
        </Button>
        <RecheckStatus state={recheck.state} />
      </div>
    </div>
  );
};
