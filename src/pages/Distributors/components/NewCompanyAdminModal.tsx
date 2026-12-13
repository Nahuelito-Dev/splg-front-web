import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { accountFields } from '../../../common/forms/accountSchema';
import { Button, Form, FormInput, FormTextArea, Modal } from '../../../common/components/ui';
import { errorMessage } from '../../../services/api/errors';
import { useCreateCompanyAdmin } from '../../../services/queries/platformConsole';
import { notify } from '../../../utils/notifications';
import { statusReasonSchema } from '../companyStatus';

const schema = z.object({
  fullName: accountFields.full_name,
  email: z.string().trim().email('Ingresá un correo válido'),
  phoneNumber: z.union([z.literal(''), accountFields.phone_number]),
  reason: statusReasonSchema,
});
type Values = z.infer<typeof schema>;
const EMPTY: Values = { fullName: '', email: '', phoneNumber: '', reason: '' };

interface Props {
  open: boolean;
  onClose: () => void;
  companyId: string;
  companyName: string;
}

/**
 * Alta de un administrador de la empresa desde la plataforma. Nadie elige ni ve su contraseña: le llega un correo con el
 * enlace para crearla. El rechazo de la API (correo en uso, tope del plan) queda a la vista sin perder lo cargado.
 */
export const NewCompanyAdminModal = ({ open, onClose, companyId, companyName }: Props) => {
  const create = useCreateCompanyAdmin(companyId);
  const methods = useForm<Values>({ resolver: zodResolver(schema), defaultValues: EMPTY });
  const [serverError, setServerError] = useState<string | null>(null);
  const { reset } = methods;

  useEffect(() => {
    if (!open) return;
    reset(EMPTY);
    setServerError(null);
  }, [open, reset]);

  const onSubmit = ({ phoneNumber, ...values }: Values) => {
    setServerError(null);
    create.mutate(
      { ...values, ...(phoneNumber && { phoneNumber }) },
      {
        onSuccess: () => {
          notify.success(`Le enviamos a ${values.email} el enlace para crear su contraseña`);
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
      title={`Nuevo administrador de ${companyName}`}
      description="Le llega un correo con el enlace para crear su contraseña. Se avisa a los demás administradores de la empresa y queda en la auditoría."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={create.isPending}>
            Cancelar
          </Button>
          <Button type="submit" form="company-admin-new" loading={create.isPending}>
            Dar de alta
          </Button>
        </>
      }
    >
      <Form methods={methods} id="company-admin-new" onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <FormInput name="fullName" label="Nombre completo" required autoComplete="off" />
        <FormInput name="email" label="Correo" type="email" required autoComplete="off" />
        <FormInput name="phoneNumber" label="Teléfono (opcional)" type="tel" placeholder="+5493764000000" />
        <div className="sm:col-span-2">
          <FormTextArea name="reason" label="Motivo" required placeholder="Por qué lo da de alta la plataforma" />
        </div>
        {serverError && (
          <p role="alert" className="text-sm font-medium text-danger sm:col-span-2">
            {serverError}
          </p>
        )}
      </Form>
    </Modal>
  );
};
