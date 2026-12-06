import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button, Form, FormSelect, FormTextArea, Modal } from '../../../../common/components/ui';
import { errorMessage } from '../../../../services/api/errors';
import type { LeadDiscardReason, LeadStatus } from '../../../../services/api/leads';
import { useChangeLeadStatus } from '../../../../services/queries/leads';
import { notify } from '../../../../utils/notifications';
import { canTransition, DISCARD_LABEL, STATUSES, STATUS_LABEL } from '../leadRules';
import { noteKind, statusChangeSchema, type StatusChangeValues } from './statusChangeSchema';

interface Props {
  leadId: string;
  current: LeadStatus;
  open: boolean;
  onClose: () => void;
}

const defaults: StatusChangeValues = { target: '', reason: '', note: '' };

export const StatusChangeModal = ({ leadId, current, open, onClose }: Props) => {
  const change = useChangeLeadStatus();
  const schema = useMemo(() => statusChangeSchema(current), [current]);
  const methods = useForm<StatusChangeValues>({ resolver: zodResolver(schema), defaultValues: defaults });
  const { control, reset } = methods;
  const [target, reason] = useWatch({ control, name: ['target', 'reason'] });
  const kind = noteKind(current, target, reason);

  useEffect(() => {
    if (open) reset(defaults);
  }, [open, reset]);

  const submit = (values: StatusChangeValues) => {
    const status = values.target as LeadStatus;
    const note = values.note.trim();
    change.mutate(
      {
        id: leadId,
        body: {
          status,
          note: kind === 'reopen' ? note : undefined,
          discardReason: status === 'discarded' ? (values.reason as LeadDiscardReason) : undefined,
          discardNote: kind === 'discard' ? note : undefined,
        },
      },
      {
        onSuccess: () => {
          notify.success('Estado actualizado');
          onClose();
        },
        onError: (error) => notify.error(errorMessage(error)),
      },
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cambiar estado"
      description="Los cambios quedan registrados en el historial del lead."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="lead-status" loading={change.isPending}>
            Guardar estado
          </Button>
        </>
      }
    >
      <Form methods={methods} id="lead-status" onSubmit={submit} className="space-y-4">
        <FormSelect
          name="target"
          label="Nuevo estado"
          options={[
            { value: '', label: 'Elegí un estado' },
            ...STATUSES.filter((value) => canTransition(current, value)).map((value) => ({
              value,
              label: STATUS_LABEL[value],
            })),
          ]}
        />
        {target === 'discarded' && (
          <FormSelect
            name="reason"
            label="Motivo del descarte"
            required
            options={[
              { value: '', label: 'Elegí un motivo' },
              ...Object.entries(DISCARD_LABEL).map(([value, label]) => ({ value, label })),
            ]}
          />
        )}
        {kind && <FormTextArea name="note" label="Nota" required />}
      </Form>
    </Modal>
  );
};
