import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button, Form, FormCheckbox, FormInput, FormSelect, FormTextArea, Modal } from '../../../common/components/ui';
import { toApiError } from '../../../services/api/errors';
import type { PlatformTemplate } from '../../../services/api/types';
import { useCreatePlatformTemplate, useUpdatePlatformTemplate } from '../../../services/queries/onboarding';
import { notify } from '../../../utils/notifications';
import {
  emptyTemplate,
  formatPayload,
  KIND_LABEL,
  PAYLOAD_EXAMPLE,
  PAYLOAD_HINT,
  TEMPLATE_KINDS,
  TEMPLATE_NAME_MAX,
  templateSchema,
  toTemplateBody,
  valuesOfTemplate,
  type TemplateValues,
} from './templateRules';

const FORM_ID = 'platform-template';

interface Props {
  open: boolean;
  /** La plantilla que se edita; sin ella, es un alta. */
  template: PlatformTemplate | null;
  onClose: () => void;
}

/**
 * Alta y edición de una plantilla. El contenido se escribe como JSON y lo valida el back con las reglas del recurso
 * que el alta va a crear: sus mensajes (uno por campo) quedan a la vista sin cerrar el diálogo.
 */
export const TemplateFormModal = ({ open, template, onClose }: Props) => {
  const create = useCreatePlatformTemplate();
  const update = useUpdatePlatformTemplate();
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const methods = useForm<TemplateValues>({ resolver: zodResolver(templateSchema), defaultValues: emptyTemplate() });
  const { reset, control, setValue, getValues } = methods;
  const kind = useWatch({ control, name: 'kind' });
  const busy = create.isPending || update.isPending;

  useEffect(() => {
    if (!open) return;
    reset(template ? valuesOfTemplate(template) : emptyTemplate());
    setServerErrors([]);
  }, [open, template, reset]);

  const onKindChange = (next: TemplateValues['kind']) => {
    // Al cambiar de tipo en un alta, el ejemplo acompaña si el contenido sigue siendo el de otro ejemplo.
    const untouched = TEMPLATE_KINDS.some((k) => formatPayload(PAYLOAD_EXAMPLE[k]) === getValues('payload'));
    if (untouched) setValue('payload', formatPayload(PAYLOAD_EXAMPLE[next]));
  };

  const onSubmit = (values: TemplateValues) => {
    if (busy) return;
    setServerErrors([]);
    const body = toTemplateBody(values);
    const options = {
      onSuccess: () => {
        notify.success(template ? 'Plantilla actualizada' : 'Plantilla creada');
        onClose();
      },
      onError: (error: unknown) => setServerErrors(toApiError(error).messages),
    };
    if (template) {
      // El tipo no se cambia: el PATCH no lo admite.
      const changes = { name: body.name, region: body.region, isActive: body.isActive, payload: body.payload };
      update.mutate({ id: template.templateId, body: changes }, options);
    } else create.mutate(body, options);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeBlocked={busy}
      size="md"
      title={template ? 'Editar plantilla' : 'Nueva plantilla'}
      description={
        template
          ? 'Guardar sube la versión. Las empresas ya dadas de alta no cambian: lo que copiaron es de cada una.'
          : 'Lo que el alta guiada copia a una empresa nueva para que no arranque vacía.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" form={FORM_ID} loading={busy}>
            {template ? 'Guardar' : 'Crear plantilla'}
          </Button>
        </>
      }
    >
      <Form methods={methods} id={FORM_ID} onSubmit={onSubmit} className="space-y-4">
        {serverErrors.length > 0 && (
          <div role="alert" className="rounded-lg border border-danger bg-danger-soft px-3 py-2 text-sm text-danger">
            <p className="font-semibold">No se pudo guardar</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {serverErrors.map((message) => (
                <li key={message} className="break-words">
                  {message}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormSelect
            name="kind"
            label="Tipo"
            required
            disabled={Boolean(template)}
            hint={template ? 'El tipo no se cambia' : undefined}
            options={TEMPLATE_KINDS.map((value) => ({ value, label: KIND_LABEL[value] }))}
            onChange={(event) => onKindChange(event.target.value as TemplateValues['kind'])}
          />
          <FormInput
            name="name"
            label="Nombre"
            required
            maxLength={TEMPLATE_NAME_MAX}
            placeholder="Catálogo estándar"
          />
        </div>
        <FormInput
          name="region"
          label="Región (opcional)"
          maxLength={TEMPLATE_NAME_MAX}
          placeholder="Posadas, Misiones"
          hint="Para reconocerla al elegirla en el alta."
        />
        <FormTextArea
          name="payload"
          label="Contenido (JSON)"
          required
          rows={12}
          spellCheck={false}
          className="font-mono text-xs"
          hint={PAYLOAD_HINT[kind]}
        />
        <FormCheckbox name="isActive" label="Activa" hint="Las inactivas no se ofrecen en el alta guiada." />
      </Form>
    </Modal>
  );
};
