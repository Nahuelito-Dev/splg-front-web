import { useState } from 'react';
import { Link2 } from 'lucide-react';
import { Badge, Button } from '../../../common/components/ui';
import { missingPermisoHint, usePermiso } from '../../../hooks';
import type { OrderPaymentCheckout } from '../../../services/api/types';
import { useCreatePaymentCheckout } from '../../../services/queries/orders';
import { formatCurrencyExact, formatDateTime } from '../../../utils/format';
import { chargeKindLabel, checkoutErrorMessage, CHECKOUT_PERMISO } from './paymentCheckout';
import { PaymentLink } from './PaymentLink';

interface Props {
  orderId: string;
  /** Texto del botón; por omisión «Generar enlace de pago». */
  label?: string;
}

/**
 * «Generar enlace de pago»: pide al back el enlace de lo que falte cobrar (pedido, seña o saldo) y deja copiarlo. El
 * importe y el vencimiento son los que devuelve el back. Se muestra con el permiso `pedidos.gestionar`; cada `code`
 * de error tiene su mensaje, y un 4xx nunca se toma por éxito.
 */
export const GeneratePaymentLink = ({ orderId, label = 'Generar enlace de pago' }: Props) => {
  const permiso = usePermiso(CHECKOUT_PERMISO);
  const checkout = useCreatePaymentCheckout();
  const [result, setResult] = useState<OrderPaymentCheckout | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!permiso.allowed) return null;

  const generate = () => {
    setError(null);
    checkout.mutate(orderId, {
      onSuccess: setResult,
      onError: (e) => {
        setResult(null);
        setError(checkoutErrorMessage(e));
      },
    });
  };

  return (
    <div className="mt-3">
      <Button
        variant="secondary"
        size="sm"
        icon={<Link2 />}
        loading={checkout.isPending}
        title={missingPermisoHint(permiso, 'Gestionar los pedidos')}
        onClick={generate}
      >
        {label}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-xs text-danger">
          {error}
        </p>
      )}
      {result && (
        <div role="status" aria-live="polite">
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
            <Badge label={{ text: chargeKindLabel(result.chargeKind) ?? result.chargeKind, tone: 'info' }} />
            <span>
              Importe <strong className="tabular-nums text-ink">{formatCurrencyExact(result.amount)}</strong>
            </span>
            <span>· vence el {formatDateTime(result.expiresAt)}</span>
            {result.reused && <span>· ya había uno vigente</span>}
          </div>
          <PaymentLink url={result.paymentUrl} title={`Enlace de pago · ${chargeKindLabel(result.chargeKind) ?? ''}`} />
        </div>
      )}
    </div>
  );
};
