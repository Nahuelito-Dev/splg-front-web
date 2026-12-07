import { zodResolver } from '@hookform/resolvers/zod';
import { CircleCheck } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useForm, useWatch, type FieldPath } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Button,
  Card,
  DetailList,
  EmptyState,
  ErrorState,
  Form,
  PageContainer,
  PageHeader,
  Skeleton,
  cx,
} from '../../../common/components/ui';
import { toApiError } from '../../../services/api/errors';
import type { OnboardingConflict, OnboardingPlanOption, OnboardingResult } from '../../../services/api/types';
import {
  useCreateOnboarding,
  useOnboardingOptions,
  useOfferedTemplates,
  useValidateOnboarding,
} from '../../../services/queries/onboarding';
import { useLeadDraft } from '../../../services/queries/leads';
import { itemCountLabel } from '../Templates/templateRules';
import { OnboardingHistory } from './OnboardingHistory';
import {
  CompanyStep,
  ConfirmStep,
  FirstAdminStep,
  ModulesStep,
  PlanStep,
  TemplatesStep,
  ThemeStep,
} from './OnboardingSteps';
import {
  EMPTY_VALUES,
  fieldOfCode,
  hasInput,
  loginUrl,
  onboardingSchema,
  planModules,
  sectionOf,
  slugFrom,
  STEP_FIELDS,
  stepOfConflict,
  STEPS,
  toBody,
  type OnboardingValues,
  type StepId,
} from './onboardingRules';

const FORM_ID = 'onboarding-wizard';

const indexOf = (id: StepId) => STEPS.findIndex((step) => step.id === id);

interface StepperProps {
  current: number;
  reached: number;
  onGo: (index: number) => void;
}

/** Los pasos: se puede volver a cualquiera ya recorrido; hacia adelante se avanza con «Siguiente». */
const Stepper = ({ current, reached, onGo }: StepperProps) => (
  <nav aria-label="Pasos del alta">
    <p className="text-sm font-medium text-ink sm:hidden">
      Paso {current + 1} de {STEPS.length}: {STEPS[current].title}
    </p>
    <ol className="hidden flex-wrap gap-x-1 gap-y-2 sm:flex">
      {STEPS.map((step, index) => {
        const state = index === current ? 'current' : index <= reached ? 'done' : 'pending';
        return (
          <li key={step.id} className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onGo(index)}
              disabled={state === 'pending'}
              aria-current={state === 'current' ? 'step' : undefined}
              className={cx(
                'flex h-8 items-center gap-2 rounded-full border px-3 text-xs font-medium',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                state === 'current' && 'border-primary bg-primary-soft text-primary-strong',
                state === 'done' && 'border-outline bg-surface text-ink hover:bg-surface-hover',
                state === 'pending' && 'cursor-not-allowed border-outline bg-surface-muted text-faint',
              )}
            >
              <span aria-hidden="true" className="tabular-nums">
                {index + 1}
              </span>
              {step.title}
            </button>
            {index < STEPS.length - 1 && <span aria-hidden="true" className="h-px w-3 bg-outline" />}
          </li>
        );
      })}
    </ol>
  </nav>
);

interface DoneProps {
  result: OnboardingResult;
  companyName: string;
  adminEmail: string;
  inTrial: boolean;
  onAgain: () => void;
}

/** La empresa quedó creada: por dónde entra, a quién se le avisó y qué se copió. */
const Done = ({ result, companyName, adminEmail, inTrial, onAgain }: DoneProps) => {
  const url = loginUrl(result.slug, window.location.origin);
  const [copied, setCopied] = useState(false);
  const copy = () =>
    void navigator.clipboard?.writeText(url).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  return (
    <Card className="space-y-4 p-5">
      <div role="status" className="flex items-start gap-3">
        <CircleCheck aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0 text-success" />
        <div className="min-w-0">
          <h2 className="break-words text-base font-semibold text-ink">«{companyName}» quedó creada</h2>
          <p className="mt-0.5 text-sm text-ink-2">
            {inTrial ? 'Está en prueba. ' : ''}Le enviamos a {adminEmail} el enlace para crear su contraseña.
          </p>
        </div>
      </div>
      <DetailList
        items={[
          {
            label: 'Ingreso de la empresa',
            wide: true,
            value: (
              <span className="flex flex-wrap items-center gap-2">
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="break-all font-mono text-primary hover:underline"
                >
                  {url}
                </a>
                <Button size="sm" variant="secondary" onClick={copy}>
                  {copied ? 'Copiado' : 'Copiar'}
                </Button>
              </span>
            ),
          },
          {
            label: 'Lo que se copió',
            wide: true,
            value:
              result.applied.length === 0
                ? 'Nada: la empresa arranca sin productos ni zonas.'
                : result.applied
                    .map(
                      (applied) =>
                        `${itemCountLabel(applied.kind as Parameters<typeof itemCountLabel>[0], applied.created)} de «${applied.name}» (v${applied.version})`,
                    )
                    .join(' · '),
          },
        ]}
      />
      <div className="flex flex-wrap gap-2">
        <Link
          to={`/distributors/${result.distributorId}`}
          className="inline-flex h-10 items-center rounded-[10px] border border-outline bg-surface px-4 text-[13px] font-medium text-ink shadow-control hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          Ver la empresa
        </Link>
        <Button onClick={onAgain}>Dar de alta otra</Button>
      </div>
    </Card>
  );
};

/** El borrador no salió: si el lead no existe (404) o no se puede convertir (409), reintentar no cambia nada. */
const LeadDraftError = ({ error, onRetry }: { error: unknown; onRetry: () => void }) => {
  const { status, messages } = toApiError(error);
  if (status !== 404 && status !== 409) {
    return <ErrorState error={error} resource="El borrador del lead" onRetry={onRetry} />;
  }
  return (
    <EmptyState
      title="No se puede dar de alta desde este lead"
      description={messages.join('. ')}
      action={
        <Link to="/platform/leads" className="text-sm font-medium text-primary hover:underline">
          Volver a Leads
        </Link>
      }
    />
  );
};

/**
 * «Alta guiada» de la plataforma: crea una empresa completa en siete pasos. Cada paso valida su forma acá y sus
 * conflictos en el back (`validate`): slug o correo en uso, plan, plantillas, módulos y contraste del color. El alta
 * lleva una clave de idempotencia por intento: reintentar el mismo cuerpo no crea otra empresa.
 */
export const OnboardingWizard = () => {
  const [search] = useSearchParams();
  const leadId = search.get('leadId');
  const draftQuery = useLeadDraft(leadId);
  // Lead inexistente o no convertible: el aviso basta; el asistente vacío debajo sólo confunde.
  const draftBlocked = Boolean(
    leadId && draftQuery.error && [404, 409].includes(toApiError(draftQuery.error).status ?? 0),
  );
  const optionsQuery = useOnboardingOptions();
  const templatesQuery = useOfferedTemplates();
  const validate = useValidateOnboarding();
  const create = useCreateOnboarding();
  const methods = useForm<OnboardingValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: EMPTY_VALUES,
    mode: 'onTouched',
  });
  const { control, trigger, getValues, setValue, setError, reset, setFocus } = methods;
  const [current, setCurrent] = useState(0);
  const [reached, setReached] = useState(0);
  const [slugTouched, setSlugTouched] = useState(false);
  const [notices, setNotices] = useState<string[]>([]);
  const [done, setDone] = useState<{ result: OnboardingResult; values: OnboardingValues; inTrial: boolean } | null>(
    null,
  );
  /** La clave del intento: la misma mientras el cuerpo no cambie, así un reintento no crea otra empresa. */
  const attempt = useRef<{ key: string; body: string } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const draftLoaded = useRef<string | null>(null);

  const options = optionsQuery.data;
  const planCode = useWatch({ control, name: 'plan.code' });
  const plan = options?.plans.find((candidate) => candidate.code === planCode);
  const step = STEPS[current];
  const busy = validate.isPending || create.isPending;

  // El borrador viene del lead, no de la URL: así se precargan sólo los datos que el back autorizó a copiar.
  useEffect(() => {
    if (!leadId || !draftQuery.data || draftLoaded.current === leadId) return;
    const draft = draftQuery.data;
    reset({
      ...EMPTY_VALUES,
      company: {
        ...EMPTY_VALUES.company,
        name: draft.companyName,
        slug: slugFrom(draft.companyName),
        email: draft.adminEmail ?? '',
        phone: draft.adminPhone ?? '',
      },
      firstAdmin: { ...EMPTY_VALUES.firstAdmin, fullName: draft.adminName, email: draft.adminEmail ?? '' },
    });
    draftLoaded.current = leadId;
  }, [draftQuery.data, leadId, reset]);

  // Al cambiar de paso el foco va al título: quien usa teclado o lector sabe dónde quedó.
  useEffect(() => {
    heading.current?.focus();
  }, [current]);

  const pickPlan = (picked: OnboardingPlanOption) => {
    setValue('plan.code', picked.code, { shouldValidate: true });
    if (picked.trialDays === null) setValue('plan.trialDays', '');
    // Los módulos arrancan con los del plan elegido; cambiar de plan descarta las excepciones que se habían marcado.
    setValue('modules', planModules(picked, options?.modules.map((module) => module.key) ?? []));
  };

  const goTo = (index: number) => {
    setNotices([]);
    setCurrent(index);
    setReached((value) => Math.max(value, index));
  };

  /** Lleva cada conflicto a su campo; los que no tienen campo quedan como aviso del paso. */
  const showConflicts = (conflicts: OnboardingConflict[]) => {
    const loose: string[] = [];
    for (const conflict of conflicts) {
      if (hasInput(conflict)) {
        setError(conflict.field as FieldPath<OnboardingValues>, { type: 'server', message: conflict.message });
      } else {
        loose.push(conflict.message);
      }
    }
    setNotices(loose);
    const first = conflicts[0];
    if (!first) return;
    const target = indexOf(stepOfConflict(first.field));
    if (target !== current) setCurrent(target);
    else if (hasInput(first)) setFocus(first.field as FieldPath<OnboardingValues>);
  };

  const next = async () => {
    if (busy) return;
    setNotices([]);
    if (!(await trigger(STEP_FIELDS[step.id] as FieldPath<OnboardingValues>[], { shouldFocus: true }))) return;
    const section = sectionOf(step.id, getValues(), plan);
    if (section) {
      try {
        // Con el lead: si mientras tanto lo descartaron o lo convirtieron, se avisa en este paso y no al final.
        const { valid, conflicts } = await validate.mutateAsync(leadId ? { ...section, leadId } : section);
        if (!valid) return showConflicts(conflicts);
      } catch (error) {
        return setNotices(toApiError(error).messages);
      }
    }
    goTo(current + 1);
  };

  const submit = (values: OnboardingValues) => {
    if (busy || step.id !== 'confirm') return;
    setNotices([]);
    const body = toBody(values, plan);
    const serialized = JSON.stringify(body);
    if (attempt.current?.body !== serialized) attempt.current = { key: crypto.randomUUID(), body: serialized };
    create.mutate(
      { body, idempotencyKey: attempt.current.key, leadId },
      {
        onSuccess: (result) => setDone({ result, values, inTrial: plan?.trialDays != null }),
        onError: (error) => {
          const apiError = toApiError(error);
          const field = fieldOfCode(apiError.code);
          if (field) {
            showConflicts([{ field, code: apiError.code ?? '', message: apiError.messages[0] ?? '' }]);
          } else {
            setNotices(apiError.messages);
          }
        },
      },
    );
  };

  const onEnter = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' || step.id === 'confirm' || !(event.target instanceof HTMLInputElement)) return;
    if (event.target.type === 'checkbox' || event.target.type === 'radio') return;
    event.preventDefault();
    void next();
  };

  const again = () => {
    attempt.current = null;
    reset(EMPTY_VALUES);
    setSlugTouched(false);
    setNotices([]);
    setCurrent(0);
    setReached(0);
    setDone(null);
    create.reset();
  };

  return (
    <PageContainer>
      <PageHeader
        title="Alta guiada"
        description={
          leadId
            ? 'Creá la empresa desde este lead: los datos de contacto ya están precargados y, al completar el alta, el lead quedará convertido en cliente.'
            : 'Crea una empresa lista para trabajar: sus datos, su primer administrador, el plan, el catálogo y las zonas de una plantilla, su color y sus módulos.'
        }
        actions={
          <Link
            to="/platform/templates"
            className="inline-flex h-10 items-center rounded-[10px] border border-outline bg-surface px-4 text-[13px] font-medium text-ink shadow-control hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            Plantillas
          </Link>
        }
      />
      {leadId && draftQuery.error && (
        <Card>
          <LeadDraftError error={draftQuery.error} onRetry={() => void draftQuery.refetch()} />
        </Card>
      )}
      {draftBlocked ? null : done ? (
        <Done
          result={done.result}
          companyName={done.values.company.name.trim()}
          adminEmail={done.values.firstAdmin.email.trim().toLowerCase()}
          inTrial={done.inTrial}
          onAgain={again}
        />
      ) : optionsQuery.error ? (
        <Card>
          <ErrorState
            error={optionsQuery.error}
            resource="Las opciones del alta"
            onRetry={() => void optionsQuery.refetch()}
          />
        </Card>
      ) : !options ? (
        <Card>
          <div role="status" aria-label="Cargando el alta guiada" className="space-y-3 p-5">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </Card>
      ) : (
        <Card className="space-y-5 p-4 sm:p-5">
          <Stepper current={current} reached={reached} onGo={goTo} />
          <div>
            <h2 ref={heading} tabIndex={-1} className="text-base font-semibold text-ink focus:outline-none">
              {step.title}
            </h2>
            <p className="mt-0.5 text-sm text-ink-2">{step.description}</p>
          </div>
          {notices.length > 0 && (
            <div role="alert" className="rounded-lg border border-danger bg-danger-soft px-3 py-2 text-sm text-danger">
              <ul className={cx(notices.length > 1 && 'list-disc space-y-0.5 pl-5')}>
                {notices.map((notice) => (
                  <li key={notice} className="break-words">
                    {notice}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Form methods={methods} id={FORM_ID} onSubmit={submit} className="space-y-5">
            {/* Enter en un campo avanza de paso: el envío del formulario entero sólo vale en «Confirmar». */}
            <div onKeyDown={onEnter}>
              {step.id === 'company' && (
                <CompanyStep slugTouched={slugTouched} onSlugTouched={() => setSlugTouched(true)} />
              )}
              {step.id === 'firstAdmin' && <FirstAdminStep />}
              {step.id === 'plan' && <PlanStep plans={options.plans} onPick={pickPlan} />}
              {step.id === 'templates' && <TemplatesStep />}
              {step.id === 'theme' && <ThemeStep />}
              {step.id === 'modules' && <ModulesStep options={options} plan={plan} />}
              {step.id === 'confirm' && (
                <ConfirmStep values={getValues()} options={options} plan={plan} templates={templatesQuery.data ?? []} />
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline pt-4">
              <Button variant="secondary" disabled={current === 0 || busy} onClick={() => goTo(current - 1)}>
                Anterior
              </Button>
              {step.id === 'confirm' ? (
                <Button type="submit" loading={create.isPending}>
                  {create.isError ? 'Reintentar el alta' : 'Crear la empresa'}
                </Button>
              ) : (
                <Button loading={validate.isPending} onClick={() => void next()}>
                  Siguiente
                </Button>
              )}
            </div>
          </Form>
        </Card>
      )}
      <OnboardingHistory />
    </PageContainer>
  );
};
