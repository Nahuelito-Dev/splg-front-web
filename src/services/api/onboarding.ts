import { env } from '../../config/env';
import { http } from './httpClient';
import type {
  CreateOnboardingBody,
  CreatePlatformTemplateBody,
  OnboardingHistory,
  OnboardingOptions,
  OnboardingResult,
  OnboardingValidation,
  PlatformTemplate,
  PlatformTemplatePreview,
  PlatformTemplates,
  UpdatePlatformTemplateBody,
  ValidateOnboardingBody,
} from './types';

/**
 * Alta guiada de empresas y sus plantillas (`/v3/platform/onboarding` y `/v3/platform/templates`). Todo es del
 * administrador general: a cualquier otro rol la API le responde 403.
 */
const V3 = { baseURL: env.apiUrlV3 };

export type TemplateKind = PlatformTemplate['kind'];

/** GET /v3/platform/onboarding/options: los planes (con sus módulos, topes y días de prueba) y el catálogo de módulos. */
export const getOnboardingOptions = async (): Promise<OnboardingOptions> => {
  const { data } = await http.get<OnboardingOptions>('/platform/onboarding/options', V3);
  return data;
};

/** POST /v3/platform/onboarding/validate: los conflictos de lo cargado hasta ahora (200 siempre que el formato valga). */
export const validateOnboarding = async (body: ValidateOnboardingBody): Promise<OnboardingValidation> => {
  const { data } = await http.post<OnboardingValidation>('/platform/onboarding/validate', body, V3);
  return data;
};

/**
 * POST /v3/platform/onboarding: crea la empresa completa o nada. `idempotencyKey` (UUID v4) identifica el intento:
 * repetirlo con el mismo cuerpo devuelve el mismo 201 sin crear otra empresa.
 */
export const createOnboarding = async (
  body: CreateOnboardingBody,
  idempotencyKey: string,
  /** Lead que inicia esta alta; el contrato v3 lo convierte a cliente al finalizar la transacción. */
  leadId?: string | null,
): Promise<OnboardingResult> => {
  const { data } = await http.post<OnboardingResult>(
    '/platform/onboarding',
    { ...body, leadId: leadId || undefined },
    {
      ...V3,
      headers: { 'Idempotency-Key': idempotencyKey },
    },
  );
  return data;
};

export interface PageParams {
  limit: number;
  offset: number;
}

/** GET /v3/platform/onboarding: las altas hechas y las fallidas, de la más nueva a la más vieja. */
export const listOnboardingHistory = async (params: PageParams): Promise<OnboardingHistory> => {
  const { data } = await http.get<OnboardingHistory>('/platform/onboarding', { ...V3, params });
  return data;
};

export interface TemplatesParams extends PageParams {
  kind?: TemplateKind;
  includeInactive?: boolean;
}

/** GET /v3/platform/templates: por tipo y nombre; sin `includeInactive`, sólo las que ofrece el alta. */
export const listPlatformTemplates = async ({
  kind,
  includeInactive,
  ...page
}: TemplatesParams): Promise<PlatformTemplates> => {
  const { data } = await http.get<PlatformTemplates>('/platform/templates', {
    ...V3,
    params: { ...page, kind: kind || undefined, includeInactive: includeInactive || undefined },
  });
  return data;
};

/** Lo más que el back da por página en `GET /v3/platform/templates`. */
export const TEMPLATES_PAGE_MAX = 100;
const OFFERED_KINDS: readonly TemplateKind[] = ['catalog', 'coverage_zones', 'process_params'];

/**
 * Todas las plantillas que ofrece el alta: pedidas por tipo y recorriendo todas las páginas, así ninguna queda
 * afuera aunque haya más de una página de un tipo.
 */
export const listOfferedTemplates = async (): Promise<PlatformTemplate[]> => {
  const byKind = await Promise.all(
    OFFERED_KINDS.map(async (kind) => {
      const all: PlatformTemplate[] = [];
      for (let offset = 0; ; offset += TEMPLATES_PAGE_MAX) {
        const { data, total } = await listPlatformTemplates({ kind, limit: TEMPLATES_PAGE_MAX, offset });
        all.push(...data);
        if (data.length === 0 || all.length >= total) return all;
      }
    }),
  );
  return byKind.flat();
};

/** GET /v3/platform/templates/:id/preview: lo que el alta crearía con la plantilla. */
export const getPlatformTemplatePreview = async (id: string): Promise<PlatformTemplatePreview> => {
  const { data } = await http.get<PlatformTemplatePreview>(`/platform/templates/${id}/preview`, V3);
  return data;
};

/** POST /v3/platform/templates (400 `TEMPLATE_INVALID` con un mensaje por campo; 409 `TEMPLATE_NAME_TAKEN`). */
export const createPlatformTemplate = async (body: CreatePlatformTemplateBody): Promise<PlatformTemplate> => {
  const { data } = await http.post<PlatformTemplate>('/platform/templates', body, V3);
  return data;
};

/** PATCH /v3/platform/templates/:id: cambia lo que viene y sube la versión; no toca a ninguna empresa. */
export const updatePlatformTemplate = async (
  id: string,
  body: UpdatePlatformTemplateBody,
): Promise<PlatformTemplate> => {
  const { data } = await http.patch<PlatformTemplate>(`/platform/templates/${id}`, body, V3);
  return data;
};

/** DELETE /v3/platform/templates/:id: baja lógica (204); deja de ofrecerse en el alta. */
export const deletePlatformTemplate = async (id: string): Promise<void> => {
  await http.delete(`/platform/templates/${id}`, V3);
};
