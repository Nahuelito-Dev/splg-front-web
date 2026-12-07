import { useId } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Link } from 'react-router-dom';
import {
  Badge,
  DetailList,
  EmptyState,
  ErrorState,
  FormCheckbox,
  FormError,
  FormInput,
  FormSelect,
  Skeleton,
  Switch,
  cx,
} from '../../../common/components/ui';
import type { TemplateKind } from '../../../services/api/onboarding';
import type { OnboardingOptions, OnboardingPlanOption, PlatformTemplate } from '../../../services/api/types';
import { useOfferedTemplates } from '../../../services/queries/onboarding';
import { THEME_PRESETS } from '../../../theme/themePresets';
import { TemplatePreview } from '../Templates/TemplatePreview';
import { itemCountLabel, KIND_LABEL } from '../Templates/templateRules';
import {
  DISPLAY_NAME_MAX,
  EMAIL_MAX,
  LEGAL_NAME_MAX,
  limitLabel,
  loginUrl,
  NAME_MAX,
  PHONE_MAX,
  SLUG_MAX,
  slugFrom,
  TRIAL_DAYS_MAX,
  TRIAL_DAYS_MIN,
  type OnboardingValues,
} from './onboardingRules';

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

/** Paso 1: la empresa. El identificador se propone a partir del nombre hasta que se lo escribe a mano. */
export const CompanyStep = ({ slugTouched, onSlugTouched }: { slugTouched: boolean; onSlugTouched: () => void }) => {
  const { setValue, control } = useFormContext<OnboardingValues>();
  const slug = useWatch({ control, name: 'company.slug' });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormInput
        name="company.name"
        label="Nombre de la empresa"
        required
        maxLength={NAME_MAX}
        autoComplete="off"
        placeholder="Gas del Sur"
        registerOptions={{
          onChange: (event: { target: { value: string } }) => {
            if (!slugTouched) setValue('company.slug', slugFrom(event.target.value), { shouldValidate: false });
          },
        }}
      />
      <FormInput
        name="company.slug"
        label="Identificador (slug)"
        required
        maxLength={SLUG_MAX}
        autoComplete="off"
        spellCheck={false}
        placeholder="gas-del-sur"
        hint={
          slug
            ? `Ingresa por ${loginUrl(slug, window.location.origin)}. No se puede repetir.`
            : 'Minúsculas, números y guiones. Es la dirección de ingreso de la empresa.'
        }
        registerOptions={{ onChange: onSlugTouched }}
      />
      <FormInput
        name="company.legalName"
        label="Razón social (opcional)"
        maxLength={LEGAL_NAME_MAX}
        autoComplete="off"
      />
      <FormInput
        name="company.taxId"
        label="CUIT (opcional)"
        inputMode="numeric"
        maxLength={13}
        autoComplete="off"
        placeholder="30-71234567-8"
      />
      <FormInput
        name="company.email"
        label="Correo de contacto (opcional)"
        type="email"
        maxLength={EMAIL_MAX}
        autoComplete="off"
      />
      <FormInput name="company.phone" label="Teléfono (opcional)" type="tel" maxLength={PHONE_MAX} autoComplete="off" />
    </div>
  );
};

/** Paso 2: el primer administrador. No se le pone contraseña: la crea él con el enlace del correo. */
export const FirstAdminStep = () => (
  <div className="space-y-4">
    <div className="grid gap-4 sm:grid-cols-2">
      <FormInput name="firstAdmin.fullName" label="Nombre completo" required maxLength={NAME_MAX} autoComplete="off" />
      <FormInput
        name="firstAdmin.email"
        label="Correo"
        type="email"
        required
        maxLength={EMAIL_MAX}
        autoComplete="off"
        hint="Tiene que ser un correo sin cuenta en el sistema."
      />
    </div>
    <p className="rounded-lg border border-outline bg-info-soft px-3 py-2.5 text-sm text-ink">
      No se le asigna una contraseña: al crear la empresa recibe un correo con el enlace para crearla y entra por la
      dirección de ingreso de su empresa.
    </p>
  </div>
);

interface PlanStepProps {
  plans: OnboardingPlanOption[];
  onPick: (plan: OnboardingPlanOption) => void;
}

/** Paso 3: el plan, como tarjetas para elegir una. Los días de prueba sólo existen en el plan de prueba. */
export const PlanStep = ({ plans, onPick }: PlanStepProps) => {
  const { control } = useFormContext<OnboardingValues>();
  const code = useWatch({ control, name: 'plan.code' });
  const selected = plans.find((plan) => plan.code === code);
  const groupId = useId();
  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="sr-only">Plan de la empresa</legend>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => {
            const checked = plan.code === code;
            return (
              <label
                key={plan.code}
                className={cx(
                  'flex cursor-pointer flex-col gap-2 rounded-card border p-4 transition-colors',
                  'focus-within:ring-2 focus-within:ring-primary/40',
                  checked ? 'border-primary bg-primary-soft' : 'border-outline bg-surface hover:bg-surface-hover',
                )}
              >
                <span className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={groupId}
                    value={plan.code}
                    checked={checked}
                    onChange={() => onPick(plan)}
                    className="h-4 w-4 accent-primary"
                  />
                  <span className="font-semibold text-ink">{plan.name}</span>
                  {plan.trialDays !== null && <Badge label={{ text: 'En prueba', tone: 'info' }} />}
                </span>
                <span className="text-xs text-ink-2">
                  {plan.trialDays !== null ? `${plan.trialDays} días de prueba · ` : ''}
                  {plan.modules.length} {plan.modules.length === 1 ? 'módulo' : 'módulos'}
                </span>
                <span className="text-xs text-muted">
                  Choferes: {limitLabel(plan.limits.maxDrivers)} · Administradores: {limitLabel(plan.limits.maxAdmins)}{' '}
                  · Pedidos por mes: {limitLabel(plan.limits.maxOrdersMonth)}
                </span>
              </label>
            );
          })}
        </div>
        <FormError name="plan.code" />
      </fieldset>
      {selected?.trialDays != null && (
        <div className="max-w-xs">
          <FormInput
            name="plan.trialDays"
            label="Días de prueba (opcional)"
            type="number"
            inputMode="numeric"
            min={TRIAL_DAYS_MIN}
            max={TRIAL_DAYS_MAX}
            placeholder={String(selected.trialDays)}
            hint={`Sin valor, los ${selected.trialDays} del plan.`}
          />
        </div>
      )}
    </div>
  );
};

const NONE = { value: '', label: 'Sin plantilla' };

const templateOption = (template: PlatformTemplate) => ({
  value: template.templateId,
  label: `${template.name}${template.region ? ` (${template.region})` : ''} · ${itemCountLabel(template.kind, template.itemCount)}`,
});

interface TemplateFieldProps {
  name: 'templates.catalog' | 'templates.coverageZones' | 'templates.processParams';
  kind: TemplateKind;
  templates: PlatformTemplate[];
  emptyText: string;
}

const TemplateField = ({ name, kind, templates, emptyText }: TemplateFieldProps) => {
  const { control } = useFormContext<OnboardingValues>();
  const value = useWatch({ control, name });
  const ofKind = templates.filter((template) => template.kind === kind);
  return (
    <div className="space-y-3 rounded-card border border-outline p-4">
      <FormSelect
        name={name}
        label={KIND_LABEL[kind]}
        options={[NONE, ...ofKind.map(templateOption)]}
        hint={ofKind.length === 0 ? 'No hay plantillas activas de este tipo.' : undefined}
      />
      <TemplatePreview templateId={value || null} emptyText={emptyText} />
    </div>
  );
};

/** Paso 4: qué se copia a la empresa. Cada plantilla elegida muestra lo que crearía. */
export const TemplatesStep = () => {
  const query = useOfferedTemplates();
  if (query.error) {
    return <ErrorState error={query.error} resource="Las plantillas" onRetry={() => void query.refetch()} />;
  }
  if (query.isPending) {
    return (
      <div role="status" aria-label="Cargando las plantillas" className="space-y-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }
  const templates = query.data;
  if (templates.length === 0) {
    return (
      <EmptyState
        title="No hay plantillas activas"
        description="Podés seguir sin plantillas: la empresa arranca sin productos ni zonas y los carga desde su panel."
        action={
          <Link to="/platform/templates" className="text-sm font-medium text-primary hover:underline">
            Cargar plantillas
          </Link>
        }
      />
    );
  }
  return (
    <div className="space-y-4">
      <TemplateField
        name="templates.catalog"
        kind="catalog"
        templates={templates}
        emptyText="Sin plantilla, la empresa arranca sin productos y los carga desde su panel."
      />
      <TemplateField
        name="templates.coverageZones"
        kind="coverage_zones"
        templates={templates}
        emptyText="Sin plantilla, la empresa arranca sin zonas de cobertura."
      />
      <TemplateField
        name="templates.processParams"
        kind="process_params"
        templates={templates}
        emptyText="Sin plantilla, los procesos automáticos usan sus valores por omisión."
      />
    </div>
  );
};

interface ColorFieldProps {
  name: 'theme.primaryColor' | 'theme.accentColor';
  label: string;
  fallback: string;
}

/** Selector nativo + el `#RRGGBB` escrito: los dos editan el mismo campo. */
const ColorField = ({ name, label, fallback }: ColorFieldProps) => {
  const { control, setValue } = useFormContext<OnboardingValues>();
  const value = useWatch({ control, name });
  return (
    <div className="flex items-end gap-3">
      <input
        type="color"
        aria-label={`${label}: selector`}
        value={(HEX_COLOR.test(value) ? value : fallback).toLowerCase()}
        onChange={(event) => setValue(name, event.target.value.toUpperCase(), { shouldValidate: true })}
        className="h-10 w-12 shrink-0 cursor-pointer rounded-[10px] border border-outline bg-surface p-1"
      />
      <div className="min-w-0 flex-1">
        <FormInput name={name} label={label} maxLength={7} spellCheck={false} placeholder={fallback} />
      </div>
    </div>
  );
};

/** Paso 5: el color de la empresa. Si no se personaliza, nace con la apariencia por omisión. */
export const ThemeStep = () => {
  const { control, setValue } = useFormContext<OnboardingValues>();
  const theme = useWatch({ control, name: 'theme' });
  const name = useWatch({ control, name: 'company.name' });
  const fallback = THEME_PRESETS[0];
  const primary = HEX_COLOR.test(theme.primaryColor) ? theme.primaryColor : fallback.primaryColor;
  return (
    <div className="space-y-4">
      <FormCheckbox
        name="theme.custom"
        label="Personalizar la apariencia"
        hint="Sin personalizar, la empresa nace con la apariencia por omisión y la cambia desde su configuración."
      />
      {theme.custom && (
        <>
          <div role="group" aria-label="Paletas listas" className="flex flex-wrap gap-2">
            {THEME_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => {
                  setValue('theme.primaryColor', preset.primaryColor, { shouldValidate: true });
                  setValue('theme.accentColor', preset.accentColor);
                }}
                aria-pressed={theme.primaryColor.toUpperCase() === preset.primaryColor}
                className={cx(
                  'flex h-8 items-center gap-2 rounded-full border px-3 text-xs text-ink',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                  theme.primaryColor.toUpperCase() === preset.primaryColor
                    ? 'border-primary bg-primary-soft'
                    : 'border-outline bg-surface hover:bg-surface-hover',
                )}
              >
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 rounded-full"
                  style={{ background: preset.primaryColor }}
                />
                {preset.name}
              </button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <ColorField name="theme.primaryColor" label="Color principal" fallback={fallback.primaryColor} />
            <FormInput
              name="theme.displayName"
              label="Nombre para mostrar (opcional)"
              maxLength={DISPLAY_NAME_MAX}
              hint="Sin valor, el nombre de la empresa."
            />
          </div>
          <FormCheckbox
            name="theme.customAccent"
            label="Elegir también el color de acento"
            hint="Sin elegirlo, se deriva del color principal."
          />
          {theme.customAccent && (
            <div className="max-w-sm">
              <ColorField name="theme.accentColor" label="Color de acento" fallback={fallback.accentColor} />
            </div>
          )}
          <div
            aria-label="Muestra del color principal"
            role="img"
            className="flex flex-wrap items-center gap-3 rounded-card border border-outline bg-surface p-4"
          >
            <span
              className="inline-flex h-10 items-center rounded-[10px] px-4 text-[13px] font-semibold text-white"
              style={{ background: primary }}
            >
              Ingresar
            </span>
            <span className="text-sm font-semibold" style={{ color: primary }}>
              {theme.displayName.trim() || name.trim() || 'Nombre de la empresa'}
            </span>
            <span className="text-xs text-muted">
              Al pasar de paso se controla que el color contraste lo suficiente.
            </span>
          </div>
        </>
      )}
    </div>
  );
};

interface ModulesStepProps {
  options: OnboardingOptions;
  plan: OnboardingPlanOption | undefined;
}

/** Paso 6: qué queda habilitado. Lo que se aparta del plan queda como excepción de la plataforma. */
export const ModulesStep = ({ options, plan }: ModulesStepProps) => {
  const { control, setValue } = useFormContext<OnboardingValues>();
  const modules = useWatch({ control, name: 'modules' });
  return (
    <ul aria-label="Módulos de la empresa" className="divide-y divide-outline rounded-card border border-outline">
      {options.modules.map((module) => {
        const inPlan = plan?.modules.includes(module.key) ?? false;
        const enabled = modules[module.key] ?? inPlan;
        return (
          <li key={module.key} className="flex items-center justify-between gap-3 px-4 py-3">
            <span className="min-w-0">
              <span className="block break-words text-sm text-ink">{module.label}</span>
              <span className="mt-1 flex flex-wrap gap-1.5">
                <Badge
                  label={
                    inPlan ? { text: 'Lo trae el plan', tone: 'neutral' } : { text: 'Fuera del plan', tone: 'neutral' }
                  }
                />
                {enabled !== inPlan && <Badge label={{ text: 'Excepción', tone: enabled ? 'accent' : 'warn' }} />}
              </span>
            </span>
            <Switch
              checked={enabled}
              label={`${module.label} habilitado`}
              onChange={(next) => setValue(`modules.${module.key}`, next, { shouldDirty: true })}
            />
          </li>
        );
      })}
    </ul>
  );
};

interface ConfirmStepProps {
  values: OnboardingValues;
  options: OnboardingOptions;
  plan: OnboardingPlanOption | undefined;
  templates: PlatformTemplate[];
}

/** Paso 7: el resumen de lo que se va a crear. */
export const ConfirmStep = ({ values, options, plan, templates }: ConfirmStepProps) => {
  const templateName = (id: string) =>
    templates.find((template) => template.templateId === id)?.name ?? 'Sin plantilla';
  const exceptions = options.modules
    .filter((module) => (values.modules[module.key] ?? false) !== (plan?.modules.includes(module.key) ?? false))
    .map((module) => `${module.label}: ${values.modules[module.key] ? 'habilitado' : 'deshabilitado'}`);
  const trialDays = plan?.trialDays != null ? values.plan.trialDays.trim() || String(plan.trialDays) : null;
  return (
    <div className="space-y-4">
      <DetailList
        items={[
          { label: 'Empresa', value: values.company.name.trim() },
          { label: 'Ingreso', value: loginUrl(values.company.slug, window.location.origin), mono: true },
          { label: 'Primer administrador', value: values.firstAdmin.fullName.trim() },
          { label: 'Correo del administrador', value: values.firstAdmin.email.trim().toLowerCase() },
          {
            label: 'Plan',
            value: `${plan?.name ?? values.plan.code}${trialDays ? ` · ${trialDays} días de prueba` : ''}`,
          },
          {
            label: 'Apariencia',
            value: values.theme.custom ? `Color principal ${values.theme.primaryColor.toUpperCase()}` : 'Por omisión',
          },
          { label: 'Catálogo', value: templateName(values.templates.catalog) },
          { label: 'Zonas de cobertura', value: templateName(values.templates.coverageZones) },
          { label: 'Parámetros de procesos', value: templateName(values.templates.processParams) },
          {
            label: 'Módulos',
            value: exceptions.length > 0 ? exceptions.join(' · ') : 'Los que trae el plan',
            wide: exceptions.length > 1,
          },
        ]}
      />
      <p className="rounded-lg border border-outline bg-info-soft px-3 py-2.5 text-sm text-ink">
        Se crea todo junto o no se crea nada. El primer administrador recibe un correo para crear su contraseña.
      </p>
    </div>
  );
};
