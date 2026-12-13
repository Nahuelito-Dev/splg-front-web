import { useSupportScopeHint } from '../../../hooks/useSupportSession';

/**
 * En modo soporte sin «Datos personales» la API redondea las coordenadas (≈ 1 km): cada mapa y cada enlace a una
 * ubicación lo dice, para que nadie tome ese punto por la puerta del cliente.
 */
export const ApproximateLocationBadge = () =>
  useSupportScopeHint('personal_data') ? (
    <p className="pointer-events-none absolute left-2 top-2 z-10 rounded-md border border-warn/30 bg-warn-soft px-2 py-1 text-xs font-medium text-warn shadow-control">
      Ubicaciones aproximadas
    </p>
  ) : null;

/** Lo mismo, al lado de un enlace a Google Maps. */
export const ApproximateLocationText = () =>
  useSupportScopeHint('personal_data') ? <span className="text-muted"> (ubicación aproximada)</span> : null;
