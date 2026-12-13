import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getTechnicalSettings, putTechnicalSetting } from '../api/technicalSettings';
import type { SetTechnicalSettingBody, TechnicalSettings } from '../api/types';
import { queryKeys } from './queryKeys';

const key = queryKeys.technicalSettings.all;

export const useTechnicalSettings = () => useQuery({ queryKey: key, queryFn: getTechnicalSettings });

export const useSetTechnicalSetting = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { key: string; companyId?: string; body: SetTechnicalSettingBody }) =>
      putTechnicalSetting(v.key, v.body, v.companyId),
    onSuccess: (saved) => {
      queryClient.setQueryData<TechnicalSettings>(
        key,
        (old: TechnicalSettings | undefined) =>
          old && { ...old, items: old.items.map((item) => (item.key === saved.key ? saved : item)) },
      );
    },
  });
};
