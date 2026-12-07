import { describe, expect, it } from 'vitest';
import { createLeadSchema } from './createLeadSchema';

const valid = {
  contactName: 'Ana Gómez',
  companyName: 'Gas Norte',
  city: 'Córdoba',
  email: 'ana@gasnorte.com',
  phone: '',
  source: 'manual' as const,
  message: 'Quiero conocer la plataforma.',
};

describe('createLeadSchema', () => {
  it('acepta un lead con una vía de contacto', () => {
    expect(createLeadSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ['sin nombre', { contactName: '  ' }],
    ['sin contacto', { email: '', phone: '' }],
    ['con correo inválido', { email: 'no-es-correo' }],
  ])('rechaza %s', (_, change) => {
    expect(createLeadSchema.safeParse({ ...valid, ...change }).success).toBe(false);
  });
});
