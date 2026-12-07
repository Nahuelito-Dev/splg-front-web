import { z } from 'zod';
import type {
  CreateOnboardingBody,
  OnboardingConflict,
  OnboardingPlanOption,
  ValidateOnboardingBody,
} from '../../../services/api/types';

/** Las mismas reglas que `CreateOnboardingDto` del back; el back las vuelve a controlar. */
export const NAME_MIN = 2;
export const NAME_MAX = 120;
export const LEGAL_NAME_MAX = 160;
export const SLUG_MAX = 60;
export const EMAIL_MAX = 120;
export const PHONE_MIN = 6;
export const PHONE_MAX = 30;
export const TRIAL_DAYS_MIN = 1;
export const TRIAL_DAYS_MAX = 365;
export const DISPLAY_NAME_MAX = 60;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;
const NO_TEMPLATE = '';

const clean = (value: string) => value.trim().replace(/\s+/g, ' ');
const optional = (rule: (value: string) => boolean, message: string) =>
  z
    .string()
    .trim()
    .refine((value) => value === '' || rule(value), message);
const isEmail = (value: string) => z.string().email().safeParse(value).success && value.length <= EMAIL_MAX;

const companySchema = z.object({
  name: z
    .string()
    .trim()
    .min(NAME_MIN, `Tiene que tener al menos ${NAME_MIN} caracteres`)
    .max(NAME_MAX, `No puede superar los ${NAME_MAX} caracteres`),
  legalName: optional(
    (value) => value.length >= NAME_MIN && value.length <= LEGAL_NAME_MAX,
    `Tiene que tener entre ${NAME_MIN} y ${LEGAL_NAME_MAX} caracteres`,
  ),
  taxId: optional((value) => /^\d{11}$/.test(value.replace(/[\s-]/g, '')), 'El CUIT tiene 11 dígitos'),
  slug: z
    .string()
    .trim()
    .min(NAME_MIN, `Tiene que tener al menos ${NAME_MIN} caracteres`)
    .max(SLUG_MAX, `No puede superar los ${SLUG_MAX} caracteres`)
    .regex(SLUG, 'Sólo minúsculas, números y guiones (por ejemplo, gas-del-sur)'),
  email: optional(isEmail, 'Tiene que ser un correo válido'),
  phone: optional(
    (value) => value.length >= PHONE_MIN && value.length <= PHONE_MAX,
    `Tiene que tener entre ${PHONE_MIN} y ${PHONE_MAX} caracteres`,
  ),
});

const firstAdminSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(NAME_MIN, `Tiene que tener al menos ${NAME_MIN} caracteres`)
    .max(NAME_MAX, `No puede superar los ${NAME_MAX} caracteres`)
    .refine((value) => !/[<>]/.test(value), 'No puede tener los signos < ni >'),
  email: z.string().trim().refine(isEmail, 'Tiene que ser un correo válido'),
});

const planSchema = z.object({
  code: z.string().min(1, 'Elegí un plan'),
  trialDays: optional((value) => {
    const days = Number(value);
    return /^\d+$/.test(value) && days >= TRIAL_DAYS_MIN && days <= TRIAL_DAYS_MAX;
  }, `Tiene que ser un número entero entre ${TRIAL_DAYS_MIN} y ${TRIAL_DAYS_MAX}`),
});

const themeSchema = z
  .object({
    custom: z.boolean(),
    primaryColor: z.string().trim(),
    customAccent: z.boolean(),
    accentColor: z.string().trim(),
    displayName: optional(
      (value) => value.length >= NAME_MIN && value.length <= DISPLAY_NAME_MAX && !/[<>]/.test(value),
      `Tiene que tener entre ${NAME_MIN} y ${DISPLAY_NAME_MAX} caracteres, sin los signos < ni >`,
    ),
  })
  .superRefine((theme, ctx) => {
    if (!theme.custom) return;
    const invalid = (path: 'primaryColor' | 'accentColor') =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message: 'Tiene que ser un color #RRGGBB' });
    if (!HEX_COLOR.test(theme.primaryColor)) invalid('primaryColor');
    if (theme.customAccent && !HEX_COLOR.test(theme.accentColor)) invalid('accentColor');
  });

export const onboardingSchema = z.object({
  company: companySchema,
  firstAdmin: firstAdminSchema,
  plan: planSchema,
  templates: z.object({ catalog: z.string(), coverageZones: z.string(), processParams: z.string() }),
  theme: themeSchema,
  /** Qué módulos quedan habilitados; arranca con los del plan. */
  modules: z.record(z.boolean()),
});

export type OnboardingValues = z.infer<typeof onboardingSchema>;

export const EMPTY_VALUES: OnboardingValues = {
  company: { name: '', legalName: '', taxId: '', slug: '', email: '', phone: '' },
  firstAdmin: { fullName: '', email: '' },
  plan: { code: '', trialDays: '' },
  templates: { catalog: NO_TEMPLATE, coverageZones: NO_TEMPLATE, processParams: NO_TEMPLATE },
  theme: { custom: false, primaryColor: '', customAccent: false, accentColor: '', displayName: '' },
  modules: {},
};

export type StepId = 'company' | 'firstAdmin' | 'plan' | 'templates' | 'theme' | 'modules' | 'confirm';

export interface Step {
  id: StepId;
  title: string;
  description: string;
}

/** Los pasos del asistente, en orden (§P8 del diseño de la plataforma). */
export const STEPS: readonly Step[] = [
  { id: 'company', title: 'Datos', description: 'La empresa y su dirección de ingreso.' },
  {
    id: 'firstAdmin',
    title: 'Primer administrador',
    description: 'Recibe un correo con el enlace para crear su contraseña.',
  },
  { id: 'plan', title: 'Plan', description: 'Define los topes y los módulos que trae la empresa.' },
  {
    id: 'templates',
    title: 'Catálogo y zonas',
    description: 'Lo que se copia a la empresa para que no arranque vacía. Después lo edita como propio.',
  },
  { id: 'theme', title: 'Apariencia', description: 'El color con el que la empresa ve su panel y su ingreso.' },
  { id: 'modules', title: 'Módulos', description: 'Lo que queda habilitado, igual que su plan o como excepción.' },
  { id: 'confirm', title: 'Confirmar', description: 'Revisá todo antes de crear la empresa.' },
];

/** El slug que sale del nombre: sin acentos, en minúsculas y con guiones. */
export const slugFrom = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX)
    .replace(/-+$/, '');

/** La dirección de ingreso propia de la empresa. */
export const loginUrl = (slug: string, origin: string): string => `${origin}/d/${slug}/ingresar`;

/** Los módulos habilitados de entrada: los que trae el plan. */
export const planModules = (plan: OnboardingPlanOption | undefined, keys: readonly string[]): Record<string, boolean> =>
  Object.fromEntries(keys.map((key) => [key, plan?.modules.includes(key) ?? false]));

/** Sólo lo que se aparta del plan viaja como excepción. */
export const moduleOverrides = (
  modules: Record<string, boolean>,
  plan: OnboardingPlanOption | undefined,
): Record<string, boolean> =>
  Object.fromEntries(
    Object.entries(modules).filter(([key, enabled]) => (plan?.modules.includes(key) ?? false) !== enabled),
  );

const companyBody = ({ company }: OnboardingValues): CreateOnboardingBody['company'] => ({
  name: clean(company.name),
  slug: company.slug.trim(),
  legalName: clean(company.legalName) || undefined,
  taxId: company.taxId.replace(/[\s-]/g, '') || undefined,
  email: company.email.trim().toLowerCase() || undefined,
  phone: clean(company.phone) || undefined,
});

const firstAdminBody = ({ firstAdmin }: OnboardingValues): CreateOnboardingBody['firstAdmin'] => ({
  fullName: clean(firstAdmin.fullName),
  email: firstAdmin.email.trim().toLowerCase(),
});

const planBody = (
  { plan }: OnboardingValues,
  option: OnboardingPlanOption | undefined,
): CreateOnboardingBody['plan'] => ({
  code: plan.code,
  // Los días sólo valen para el plan de prueba: con otro plan no se mandan aunque hayan quedado escritos.
  trialDays: option?.trialDays != null && plan.trialDays.trim() !== '' ? Number(plan.trialDays) : undefined,
});

const templatesBody = ({ templates }: OnboardingValues): NonNullable<CreateOnboardingBody['templates']> => ({
  catalog: templates.catalog || undefined,
  coverageZones: templates.coverageZones || undefined,
  processParams: templates.processParams || undefined,
});

const themeBody = ({ theme }: OnboardingValues): CreateOnboardingBody['theme'] =>
  theme.custom
    ? {
        primaryColor: theme.primaryColor.trim().toUpperCase(),
        accentColor: theme.customAccent ? theme.accentColor.trim().toUpperCase() : null,
        displayName: clean(theme.displayName) || null,
      }
    : undefined;

/** El cuerpo del alta. */
export const toBody = (values: OnboardingValues, plan: OnboardingPlanOption | undefined): CreateOnboardingBody => {
  const templates = templatesBody(values);
  const modules = moduleOverrides(values.modules, plan);
  return {
    company: companyBody(values),
    firstAdmin: firstAdminBody(values),
    plan: planBody(values, plan),
    templates: Object.values(templates).some(Boolean) ? templates : undefined,
    modules: Object.keys(modules).length > 0 ? modules : undefined,
    theme: themeBody(values),
  };
};

/** Lo que valida `validate` al salir de cada paso: su sección (y el plan con los módulos, que dependen de él). */
export const sectionOf = (
  step: StepId,
  values: OnboardingValues,
  plan: OnboardingPlanOption | undefined,
): ValidateOnboardingBody | null => {
  switch (step) {
    case 'company':
      return { company: companyBody(values) };
    case 'firstAdmin':
      return { firstAdmin: firstAdminBody(values) };
    case 'plan':
      return { plan: planBody(values, plan) };
    case 'templates':
      return { templates: templatesBody(values) };
    case 'theme': {
      const theme = themeBody(values);
      return theme ? { theme } : null;
    }
    case 'modules':
      return { modules: moduleOverrides(values.modules, plan) };
    case 'confirm':
      return toBody(values, plan);
  }
};

/** Los campos del formulario que revisa cada paso antes de consultar al back. */
export const STEP_FIELDS: Record<StepId, readonly (keyof OnboardingValues)[]> = {
  company: ['company'],
  firstAdmin: ['firstAdmin'],
  plan: ['plan'],
  templates: ['templates'],
  theme: ['theme'],
  modules: ['modules'],
  confirm: [],
};

/** El paso al que pertenece un conflicto del back (`company.slug` → Datos). */
export const stepOfConflict = (field: string): StepId => {
  const section = field.split('.')[0];
  return STEPS.find((step) => step.id === section)?.id ?? 'confirm';
};

/** Los campos del formulario que tienen su propio lugar para mostrar un conflicto. */
const FIELDS_WITH_INPUT = new Set([
  'company.slug',
  'firstAdmin.email',
  'plan.code',
  'plan.trialDays',
  'templates.catalog',
  'templates.coverageZones',
  'templates.processParams',
  'theme.primaryColor',
  'theme.accentColor',
]);

export const hasInput = (conflict: OnboardingConflict): boolean => FIELDS_WITH_INPUT.has(conflict.field);

/** El campo del formulario al que va un error del alta por su `code` (los 409 no dicen el campo). */
export const fieldOfCode = (code: string | null): 'company.slug' | 'firstAdmin.email' | null => {
  if (code === 'DISTRIBUTOR_SLUG_TAKEN') return 'company.slug';
  if (code === 'EMAIL_ALREADY_REGISTERED') return 'firstAdmin.email';
  return null;
};

/** «Sin tope» o el número, para los topes del plan. */
export const limitLabel = (value: number | null | undefined): string =>
  value == null ? 'Sin tope' : value.toLocaleString('es-AR');

/** Por qué no se creó, en palabras, para los códigos que deja el alta. */
const FAILURES: Record<string, string> = {
  DISTRIBUTOR_SLUG_TAKEN: 'El identificador ya estaba en uso',
  EMAIL_ALREADY_REGISTERED: 'El correo del administrador ya tenía una cuenta',
  FIREBASE_UNAVAILABLE: 'El servicio de cuentas no respondió',
  IDEMPOTENCY_IN_PROGRESS: 'Había otra alta igual en curso',
  ONBOARDING_ABANDONED: 'Quedó sin terminar y se cerró sola: no se creó nada',
};

export const failureText = (error: string | null): string =>
  error ? (FAILURES[error] ?? 'Falló al crear la empresa') : '';
