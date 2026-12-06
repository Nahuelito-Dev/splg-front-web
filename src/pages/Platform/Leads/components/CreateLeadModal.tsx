import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Button, Form, FormInput, FormSelect, FormTextArea, Modal } from '../../../../common/components/ui';
import { errorMessage } from '../../../../services/api/errors';
import { useCreateLead } from '../../../../services/queries/leads';
import { notify } from '../../../../utils/notifications';
import { createLeadSchema, type CreateLeadFormValues } from './createLeadSchema';

interface Props {
  open: boolean;
  onClose: () => void;
}

const defaults: CreateLeadFormValues = {
  contactName: '',
  companyName: '',
  city: '',
  email: '',
  phone: '',
  source: 'manual',
  message: '',
};

export const CreateLeadModal = ({ open, onClose }: Props) => {
  const methods = useForm<CreateLeadFormValues>({ resolver: zodResolver(createLeadSchema), defaultValues: defaults });
  const create = useCreateLead();
  const { reset } = methods;

  useEffect(() => {
    if (open) reset(defaults);
  }, [open, reset]);

  const submit = (values: CreateLeadFormValues) => {
    create.mutate(
      {
        ...values,
        companyName: values.companyName || null,
        city: values.city || null,
        email: values.email || null,
        phone: values.phone || null,
        message: values.message || null,
      },
      {
        onSuccess: () => {
          notify.success('Lead creado');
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
      title="Nuevo lead"
      description="Carga manual para que el equipo comercial continúe el contacto."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="lead-create" loading={create.isPending}>
            Crear lead
          </Button>
        </>
      }
    >
      <Form methods={methods} id="lead-create" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <FormInput name="contactName" label="Nombre de contacto" required />
        <FormInput name="companyName" label="Empresa" />
        <FormInput name="city" label="Ciudad" />
        <FormSelect
          name="source"
          label="Origen"
          options={[
            { value: 'manual', label: 'Manual' },
            { value: 'whatsapp', label: 'WhatsApp' },
          ]}
        />
        <FormInput name="email" label="Correo" type="email" />
        <FormInput name="phone" label="Teléfono" />
        <div className="sm:col-span-2">
          <FormTextArea name="message" label="Mensaje" rows={4} />
        </div>
      </Form>
    </Modal>
  );
};
