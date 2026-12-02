import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button, Form, FormSelect, FormTextArea, Modal } from '../../common/components/ui';
import type { FailedDeliveryBody, RouteSheetExecutionStop } from '../../services/api/types';
import { isSheetBusy, useReportFailedDelivery } from '../../services/queries/routeSheets';
import { notify } from '../../utils/notifications';
import { newUuid } from '../../utils/uuid';
import { failedDeliveryErrorText, notifySheetError } from './routeSheetErrors';
import { FAILED_REASON, failedOutcomeText, stopName } from './routeSheetLabels';
import { failedStopSchema, type FailedStopValues } from './routeSheetSchemas';

interface Props {
  stop: RouteSheetExecutionStop;
  onClose: () => void;
}

/**
 * «No pude entregar» en nombre del chofer (`POST /v3/orders/:id/failed-delivery`, sin ubicación): el motivo (y la nota)
 * quedan en la visita fallida y el sistema decide si el pedido sigue en el recorrido o tiene una nueva visita.
 */
export const FailedStopModal = ({ stop, onClose }: Props) => {
  const formId = useId();
  const fail = useReportFailedDelivery();
  const [serverError, setServerError] = useState<string | null>(null);
  const methods = useForm<FailedStopValues>({
    resolver: zodResolver(failedStopSchema),
    defaultValues: { reason: '' as FailedStopValues['reason'], note: '' },
  });
  const name = stopName(stop);
  // La misma clave mientras no cambie lo que se manda: un reintento tras un corte no duplica la visita fallida.
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const submit = (values: FailedStopValues) => {
    setServerError(null);
    const note = values.note.trim();
    const body: FailedDeliveryBody = note ? { reason: values.reason, note } : { reason: values.reason };
    const fingerprint = JSON.stringify(body);
    if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, key: newUuid() };
    fail.mutate(
      { orderId: stop.orderId, body, idempotencyKey: attempt.current.key },
      {
        onSuccess: (result) => {
          notify.success(failedOutcomeText(name, result));
          onClose();
        },
        onError: (error) => {
          if (isSheetBusy(error)) {
            notifySheetError(error);
            onClose();
          } else setServerError(failedDeliveryErrorText(error));
        },
      },
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      closeBlocked={fail.isPending}
      size="sm"
      title={`No se pudo entregar a ${name}`}
      description={
        stop.failedAttempts > 0
          ? 'Ya es el segundo intento: la parada sale de la hoja y el sistema propone una nueva visita para el próximo día con hoja. Al cliente y al chofer les llega el aviso.'
          : 'El pedido sigue siendo del chofer y pasa al final del recorrido. Si vuelve a fallar, el sistema propone una nueva visita para otro día.'
      }
      footer={
        <>
          <Button variant="secondary" disabled={fail.isPending} onClick={onClose}>
            Volver
          </Button>
          <Button type="submit" form={formId} variant="danger" loading={fail.isPending}>
            Marcar no entregado
          </Button>
        </>
      }
    >
      <Form methods={methods} id={formId} onSubmit={submit} className="grid gap-4">
        <FormSelect
          name="reason"
          label="Motivo"
          options={[
            { value: '', label: 'Elegí el motivo' },
            ...Object.entries(FAILED_REASON).map(([value, label]) => ({ value, label })),
          ]}
        />
        <FormTextArea name="note" label="Detalle" hint="Obligatorio con «Otro». De 3 a 300 caracteres." />
      </Form>
      {serverError && (
        <p role="alert" className="mt-4 text-sm text-danger">
          {serverError}
        </p>
      )}
    </Modal>
  );
};
