import { z } from 'zod';

/** Reglas de la carga manual; un lead siempre necesita un contacto y una vía para responderle. */
export const createLeadSchema = z
  .object({
    contactName: z.string().trim().min(1, 'Indicá el nombre de contacto'),
    companyName: z.string().trim(),
    city: z.string().trim(),
    email: z.string().trim().email('Ingresá un correo válido').or(z.literal('')),
    phone: z.string().trim(),
    source: z.enum(['manual', 'whatsapp']),
    message: z.string().trim(),
  })
  .refine((values) => Boolean(values.email || values.phone), {
    message: 'Indicá al menos un correo o teléfono',
    path: ['email'],
  });

export type CreateLeadFormValues = z.infer<typeof createLeadSchema>;
