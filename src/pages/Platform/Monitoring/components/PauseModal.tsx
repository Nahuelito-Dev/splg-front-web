import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button, Form, FormInput, FormTextArea, Modal } from '../../../../common/components/ui';
import { errorMessage } from '../../../../services/api/errors';
import type { ProcessKey } from '../../../../services/api/processMonitor';
import { usePauseProcess } from '../../../../services/queries/processMonitor';
import { notify } from '../../../../utils/notifications';
import {
  PAUSE_MESSAGE_MAX,
  PAUSE_REASON_MAX,
  PAUSE_REASON_MIN,
  pauseSchema,
  toPauseBody,
  type PauseInput,
  type PauseValues,
} from '../monitoringRules';

const FORM_ID = 'process-pause';

export interface PauseTarget {
  process: ProcessKey;
  processTitle: string;
  /** Sin empresa, la pausa es del proceso entero. */
  company?: { id: string; name: string };
}

interface Props {
  target: PauseTarget | null;
  onClose: () => void;
}

const EMPTY: PauseInput = { reason: '', publicMessage: '', until: '' };

/**
 * Pausar un proceso entero o una empresa (`PUT /v3/platform/processes/:process/pause`): el motivo queda en la
 * auditoría y sólo lo ve la plataforma; el mensaje público es lo único que lee la empresa.
 */
export const PauseModal = ({ target, onClose }: Props) => {
  const open = target !== null;
  const pause = usePauseProcess();
  const [serverError, setServerError] = useState<string | null>(null);
  const methods = useForm<PauseInput, unknown, PauseValues>({
    resolver: zodResolver(pauseSchema),
    defaultValues: EMPTY,
  });
  const { reset, control } = methods;
  const reason = useWatch({ control, name: 'reason' }) ?? '';
  const publicMessage = useWatch({ control, name: 'publicMessage' }) ?? '';

  useEffect(() => {
    if (!open) return;
    reset(EMPTY);
    setServerError(null);
    pause.reset();
    // `pause` cambia de identidad en cada render; sólo importa la apertura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, target?.process, target?.company?.id]);

  if (!target) return null;
  const { process, processTitle, company } = target;
  const busy = pause.isPending;

  const onSubmit = (values: PauseValues) => {
    if (busy) return;
    setServerError(null);
    pause.mutate(
      { process, body: toPauseBody(values, company?.id) },
      {
        onSuccess: () => {
          notify.success(company ? `«${processTitle}» en pausa para ${company.name}` : `«${processTitle}» en pausa`);
          onClose();
        },
        onError: (error) => setServerError(errorMessage(error)),
      },
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeBlocked={busy}
      size="sm"
      title={company ? `¿Pausar «${processTitle}» para ${company.name}?` : `¿Pausar «${processTitle}»?`}
      description={
        company
          ? 'Deja de correr sólo para esta empresa; las demás siguen igual. Queda en la auditoría.'
          : 'Deja de correr para todas las empresas hasta que lo reanudes o venza. Queda en la auditoría.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" form={FORM_ID} variant="danger" loading={busy}>
            Pausar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {serverError && (
          <p role="alert" className="rounded-lg border border-danger bg-danger-soft px-3 py-2 text-sm text-danger">
            {serverError}
          </p>
        )}
        <Form methods={methods} id={FORM_ID} onSubmit={onSubmit} className="space-y-4">
          <FormTextArea
            name="reason"
            label="Motivo"
            required
            maxLength={PAUSE_REASON_MAX}
            placeholder="Por qué se pausa: sólo lo ve la plataforma"
            hint={`Entre ${PAUSE_REASON_MIN} y ${PAUSE_REASON_MAX} caracteres · ${reason.trim().length}/${PAUSE_REASON_MAX}`}
          />
          <FormTextArea
            name="publicMessage"
            label="Mensaje para la empresa (opcional)"
            maxLength={PAUSE_MESSAGE_MAX}
            placeholder="Lo que lee la empresa en la pantalla del módulo"
            hint={`${publicMessage.trim().length}/${PAUSE_MESSAGE_MAX}`}
          />
          <FormInput
            name="until"
            label="Vence el (opcional)"
            type="datetime-local"
            hint="Sin vencimiento, sigue en pausa hasta que la reanudes."
          />
        </Form>
      </div>
    </Modal>
  );
};
