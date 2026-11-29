import type { Customer, VetoDeCliente } from '../../services/api/types';

/** El largo máximo del motivo: la misma regla que valida el back (`VetarClienteDto.reason`, 1 a 500). */
export const VETO_REASON_MAX = 500;

export const vetoReasonError = (reason: string): string | undefined =>
  reason.trim().length > VETO_REASON_MAX ? `El motivo admite hasta ${VETO_REASON_MAX} caracteres` : undefined;

export const vetoReasonHint = (reason: string): string => `${reason.trim().length} de ${VETO_REASON_MAX}`;

/** El diálogo del veto: pide el motivo y dice qué pasa (y qué no) en la empresa. */
export const vetoModalCopy = (name: string | null | undefined) => ({
  title: '¿Vetar al cliente?',
  description: `${name ?? 'El cliente'} no va a poder pedir, cotizar ni editar pedidos en esta distribuidora. En las otras empresas sigue operando normal, y sus pedidos en curso y sus reclamos siguen. El veto se puede levantar cuando quieras y queda en la historia.`,
  confirmLabel: 'Vetar',
});

export const liftVetoConfirmation = (name: string | null | undefined) => ({
  title: '¿Levantar el veto?',
  text: `${name ?? 'El cliente'} vuelve a poder pedir en esta distribuidora. El veto queda en la historia.`,
  confirmText: 'Levantar veto',
});

/** Lo que dice la ficha: el veto vigente de la empresa, o `null`. */
export const currentVeto = (customer: Pick<Customer, 'vetoed' | 'veto'>): VetoDeCliente | null =>
  customer.vetoed ? (customer.veto ?? null) : null;

export interface VetoTimelineEntry {
  id: string;
  kind: 'vetoed' | 'lifted';
  at: string;
  actorId: string | null;
  reason?: string;
  current: boolean;
}

/** La historia como hitos, del más nuevo al más viejo: cada veto da «Vetado» y, si ya se levantó, «Veto levantado». */
export const vetoTimeline = (vetos: VetoDeCliente[]): VetoTimelineEntry[] =>
  vetos
    .flatMap((veto): VetoTimelineEntry[] => [
      ...(veto.liftedAt
        ? [
            {
              id: `${veto.vetoId}-lifted`,
              kind: 'lifted' as const,
              at: veto.liftedAt,
              actorId: veto.liftedByUserId,
              current: false,
            },
          ]
        : []),
      {
        id: veto.vetoId,
        kind: 'vetoed' as const,
        at: veto.vetoedAt,
        actorId: veto.vetoedByUserId,
        reason: veto.reason,
        current: veto.liftedAt === null,
      },
    ])
    .sort((a, b) => b.at.localeCompare(a.at));
