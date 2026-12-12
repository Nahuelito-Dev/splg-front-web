import { useSupportSide } from '../../../features/chat/useSupportSide';
import type { CompanyNavCounters, PlatformNavCounters } from '../../../services/api/types';
import { useCompanyNavCounters, usePlatformNavCounters } from '../../../services/queries/navCounters';
import { NavBadge } from './NavBadge';

export type NavCounter = keyof PlatformNavCounters | keyof CompanyNavCounters;

/** Qué cuenta cada número: es su nombre accesible. */
const LABELS: Record<NavCounter, [one: string, many: string]> = {
  failingProcesses: ['proceso automático con alertas', 'procesos automáticos con alertas'],
  supportSessionsPending: ['pedido de soporte esperando a la empresa', 'pedidos de soporte esperando a las empresas'],
  trialsEndingSoon: ['prueba que vence en 7 días o menos', 'pruebas que vencen en 7 días o menos'],
  supportRequestsToApprove: ['pedido de soporte esperando tu aprobación', 'pedidos de soporte esperando tu aprobación'],
};

interface Props {
  counter: NavCounter;
  mini: boolean;
  active: boolean;
}

/** El número de pendientes de un ítem del menú. Sin pendientes, sin permiso o con error, no muestra nada. */
export const NavCounterBadge = ({ counter, mini, active }: Props) => {
  const side = useSupportSide();
  const company = useCompanyNavCounters(side === 'company' && counter === 'supportRequestsToApprove');
  const platform = usePlatformNavCounters(side === 'platform' && counter !== 'supportRequestsToApprove');
  // Con el último pedido fallido no se muestra el dato viejo.
  const count =
    counter === 'supportRequestsToApprove'
      ? side === 'company' && !company.isError
        ? (company.data?.[counter] ?? 0)
        : 0
      : side === 'platform' && !platform.isError
        ? (platform.data?.[counter] ?? 0)
        : 0;
  if (count <= 0) return null;
  const [one, many] = LABELS[counter];
  return <NavBadge count={count} label={`${count} ${count === 1 ? one : many}`} mini={mini} active={active} />;
};
