import { env } from '../../config/env';
import { http } from './httpClient';
import type { SetTechnicalSettingBody, TechnicalSetting, TechnicalSettings } from './types';

const v3 = { baseURL: env.apiUrlV3 };

/** GET /v3/platform/technical-settings: cada ajuste con su rango, el valor general y las empresas con uno propio. */
export const getTechnicalSettings = async (): Promise<TechnicalSettings> => {
  const { data } = await http.get<TechnicalSettings>('/platform/technical-settings', v3);
  return data;
};

/** PUT del valor general o, con empresa, del propio de esa empresa; `value: null` lo quita. Responde el ajuste entero. */
export const putTechnicalSetting = async (
  key: string,
  body: SetTechnicalSettingBody,
  companyId?: string,
): Promise<TechnicalSetting> => {
  const path = `/platform/technical-settings/${key}${companyId ? `/companies/${companyId}` : ''}`;
  const { data } = await http.put<TechnicalSetting>(path, body, v3);
  return data;
};
