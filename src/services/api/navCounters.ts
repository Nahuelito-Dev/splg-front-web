import { env } from '../../config/env';
import { http } from './httpClient';
import type { CompanyNavCounters, PlatformNavCounters } from './types';

/** Los contadores de pendientes del menú lateral (`/v3/…/nav-counters`). */
const V3 = { baseURL: env.apiUrlV3 };

export const getPlatformNavCounters = async (): Promise<PlatformNavCounters> =>
  (await http.get<PlatformNavCounters>('/platform/nav-counters', V3)).data;

export const getCompanyNavCounters = async (): Promise<CompanyNavCounters> =>
  (await http.get<CompanyNavCounters>('/company/nav-counters', V3)).data;
