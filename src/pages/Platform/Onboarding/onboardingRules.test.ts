import { describe, expect, it } from 'vitest';
import type { OnboardingPlanOption } from '../../../services/api/types';
import {
  EMPTY_VALUES,
  failureText,
  fieldOfCode,
  hasInput,
  limitLabel,
  loginUrl,
  moduleOverrides,
  onboardingSchema,
  planModules,
  sectionOf,
  slugFrom,
  stepOfConflict,
  toBody,
  type OnboardingValues,
} from './onboardingRules';

const limits = { maxDrivers: 3, maxAdmins: 2, maxOrdersMonth: 300, documentReadingUsdMonth: 5 };
const trial: OnboardingPlanOption = {
  code: 'trial',
  name: 'Prueba',
  trialDays: 30,
  limits,
  modules: ['chat', 'express'],
};
const basic: OnboardingPlanOption = { code: 'basic', name: 'Básico', trialDays: null, limits, modules: ['express'] };

const values = (over: Partial<OnboardingValues> = {}): OnboardingValues => ({
  ...EMPTY_VALUES,
  company: { ...EMPTY_VALUES.company, name: '  Gas   del Sur ', slug: 'gas-del-sur' },
  firstAdmin: { fullName: ' Ana  Pérez ', email: ' ANA@gasdelsur.com ' },
  plan: { code: 'trial', trialDays: '' },
  ...over,
});

const issues = (input: OnboardingValues) => {
  const result = onboardingSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
};

describe('slugFrom', () => {
  it('saca acentos, pasa a minúsculas y une con guiones', () => {
    expect(slugFrom('  Gas del Sur S.R.L. ')).toBe('gas-del-sur-s-r-l');
    expect(slugFrom('Ñandú & Cía')).toBe('nandu-cia');
    expect(slugFrom('---')).toBe('');
  });

  it('no pasa de 60 caracteres ni termina en guion', () => {
    const slug = slugFrom(`${'a'.repeat(59)} b c`);
    expect(slug).toHaveLength(59);
    expect(slug.endsWith('-')).toBe(false);
  });
});

describe('onboardingSchema', () => {
  it('acepta lo mínimo y los opcionales vacíos', () => {
    expect(issues(values())).toEqual([]);
  });

  it('marca cada dato inválido en su campo', () => {
    expect(
      issues(
        values({
          company: { name: 'x', legalName: 'y', taxId: '123', slug: 'Con Mayus', email: 'no', phone: '1' },
          firstAdmin: { fullName: '<b>', email: 'no' },
          plan: { code: '', trialDays: '0' },
        }),
      ),
    ).toEqual([
      'company.name',
      'company.legalName',
      'company.taxId',
      'company.slug',
      'company.email',
      'company.phone',
      'firstAdmin.fullName',
      'firstAdmin.email',
      'plan.code',
      'plan.trialDays',
    ]);
  });

  it('acepta el CUIT con guiones y los días de prueba de 1 a 365', () => {
    const company = { ...values().company, taxId: '30-71234567-8' };
    expect(issues(values({ company, plan: { code: 'trial', trialDays: '365' } }))).toEqual([]);
    expect(issues(values({ plan: { code: 'trial', trialDays: '366' } }))).toEqual(['plan.trialDays']);
    expect(issues(values({ plan: { code: 'trial', trialDays: '1.5' } }))).toEqual(['plan.trialDays']);
  });

  it('los colores sólo se exigen si se personaliza la apariencia', () => {
    const theme = { custom: false, primaryColor: 'rojo', customAccent: true, accentColor: '', displayName: '' };
    expect(issues(values({ theme }))).toEqual([]);
    expect(issues(values({ theme: { ...theme, custom: true } }))).toEqual(['theme.primaryColor', 'theme.accentColor']);
    expect(issues(values({ theme: { ...theme, custom: true, primaryColor: '#1d4ed8', customAccent: false } }))).toEqual(
      [],
    );
    expect(issues(values({ theme: { ...theme, displayName: 'x' } }))).toEqual(['theme.displayName']);
  });
});

describe('módulos', () => {
  it('arrancan con los del plan y sólo viaja lo que se aparta', () => {
    const modules = planModules(trial, ['chat', 'express', 'assistant']);
    expect(modules).toEqual({ chat: true, express: true, assistant: false });
    expect(moduleOverrides(modules, trial)).toEqual({});
    expect(moduleOverrides({ ...modules, chat: false, assistant: true }, trial)).toEqual({
      chat: false,
      assistant: true,
    });
    expect(planModules(undefined, ['chat'])).toEqual({ chat: false });
    expect(moduleOverrides({ chat: true }, undefined)).toEqual({ chat: true });
  });
});

describe('toBody', () => {
  it('lo mínimo: normaliza textos y no manda lo que no se cargó', () => {
    expect(toBody(values(), trial)).toEqual({
      company: { name: 'Gas del Sur', slug: 'gas-del-sur' },
      firstAdmin: { fullName: 'Ana Pérez', email: 'ana@gasdelsur.com' },
      plan: { code: 'trial' },
    });
  });

  it('completo: CUIT sin guiones, días de prueba, plantillas, excepciones y tema en mayúsculas', () => {
    const body = toBody(
      values({
        company: {
          name: 'Gas del Sur',
          legalName: ' Gas del Sur  SRL ',
          taxId: '30-71234567-8',
          slug: 'gas-del-sur',
          email: ' Contacto@Gas.com ',
          phone: ' +54 376 4000000 ',
        },
        plan: { code: 'trial', trialDays: '15' },
        templates: { catalog: 'c-1', coverageZones: '', processParams: 'p-1' },
        theme: {
          custom: true,
          primaryColor: '#1d4ed8',
          customAccent: true,
          accentColor: '#0f766e',
          displayName: ' Gas ',
        },
        modules: { chat: false, express: true },
      }),
      trial,
    );
    expect(body).toEqual({
      company: {
        name: 'Gas del Sur',
        slug: 'gas-del-sur',
        legalName: 'Gas del Sur SRL',
        taxId: '30712345678',
        email: 'contacto@gas.com',
        phone: '+54 376 4000000',
      },
      firstAdmin: { fullName: 'Ana Pérez', email: 'ana@gasdelsur.com' },
      plan: { code: 'trial', trialDays: 15 },
      templates: { catalog: 'c-1', processParams: 'p-1' },
      modules: { chat: false },
      theme: { primaryColor: '#1D4ED8', accentColor: '#0F766E', displayName: 'Gas' },
    });
  });

  it('los días de prueba no viajan con un plan que no es de prueba; el acento derivado va en null', () => {
    const body = toBody(
      values({
        plan: { code: 'basic', trialDays: '15' },
        theme: { custom: true, primaryColor: '#1D4ED8', customAccent: false, accentColor: '#000000', displayName: '' },
      }),
      basic,
    );
    expect(body.plan).toEqual({ code: 'basic' });
    expect(body.theme).toEqual({ primaryColor: '#1D4ED8', accentColor: null, displayName: null });
  });
});

describe('sectionOf', () => {
  it('cada paso valida su sección', () => {
    const input = values({ modules: { chat: false, express: true } });
    expect(sectionOf('company', input, trial)).toEqual({ company: { name: 'Gas del Sur', slug: 'gas-del-sur' } });
    expect(sectionOf('firstAdmin', input, trial)).toEqual({
      firstAdmin: { fullName: 'Ana Pérez', email: 'ana@gasdelsur.com' },
    });
    expect(sectionOf('plan', input, trial)).toEqual({ plan: { code: 'trial' } });
    expect(sectionOf('templates', input, trial)).toEqual({ templates: {} });
    expect(sectionOf('theme', input, trial)).toBeNull();
    expect(sectionOf('modules', input, trial)).toEqual({ modules: { chat: false } });
    expect(sectionOf('confirm', input, trial)).toEqual(toBody(input, trial));
  });

  it('el paso de apariencia valida el tema si se personaliza', () => {
    const theme = { custom: true, primaryColor: '#ffff00', customAccent: false, accentColor: '', displayName: '' };
    expect(sectionOf('theme', values({ theme }), trial)).toEqual({
      theme: { primaryColor: '#FFFF00', accentColor: null, displayName: null },
    });
  });
});

describe('conflictos del back', () => {
  it('cada conflicto va al paso de su sección', () => {
    expect(stepOfConflict('company.slug')).toBe('company');
    expect(stepOfConflict('firstAdmin.email')).toBe('firstAdmin');
    expect(stepOfConflict('templates.catalog')).toBe('templates');
    expect(stepOfConflict('modules.nada')).toBe('modules');
    expect(stepOfConflict('otro')).toBe('confirm');
  });

  it('distingue los que tienen campo de los que quedan como aviso', () => {
    expect(hasInput({ field: 'company.slug', code: 'X', message: 'm' })).toBe(true);
    expect(hasInput({ field: 'modules.nada', code: 'X', message: 'm' })).toBe(false);
  });

  it('los 409 del alta van a su campo por el código', () => {
    expect(fieldOfCode('DISTRIBUTOR_SLUG_TAKEN')).toBe('company.slug');
    expect(fieldOfCode('EMAIL_ALREADY_REGISTERED')).toBe('firstAdmin.email');
    expect(fieldOfCode('FIREBASE_UNAVAILABLE')).toBeNull();
    expect(fieldOfCode(null)).toBeNull();
  });
});

describe('textos', () => {
  it('la dirección de ingreso, los topes y el motivo de un alta fallida', () => {
    expect(loginUrl('gas-del-sur', 'https://panel.test')).toBe('https://panel.test/d/gas-del-sur/ingresar');
    expect(limitLabel(null)).toBe('Sin tope');
    expect(limitLabel(undefined)).toBe('Sin tope');
    expect(limitLabel(1500)).toBe('1.500');
    expect(failureText('DISTRIBUTOR_SLUG_TAKEN')).toBe('El identificador ya estaba en uso');
    expect(failureText('ONBOARDING_ABANDONED')).toBe('Quedó sin terminar y se cerró sola: no se creó nada');
    expect(failureText('algo interno')).toBe('Falló al crear la empresa');
    expect(failureText(null)).toBe('');
  });
});
