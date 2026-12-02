import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  discardEmail,
  getEmailOutbox,
  listEmailOutbox,
  resendEmail,
  type EmailOutboxFilters,
} from '../api/emailOutbox';
import { queryKeys } from './queryKeys';

const keys = queryKeys.emailOutbox;

/** Los correos de la cola (GET /v3/email-outbox), paginado en el servidor. */
export const useEmailOutbox = (filters: EmailOutboxFilters, enabled = true) =>
  useQuery({
    queryKey: keys.list(filters),
    queryFn: () => listEmailOutbox(filters),
    placeholderData: keepPreviousData,
    enabled,
  });

/** El detalle de un correo (GET /v3/email-outbox/:id). */
export const useEmailOutboxDetail = (id: string | null | undefined) =>
  useQuery({
    queryKey: keys.detail(id ?? ''),
    queryFn: () => getEmailOutbox(id ?? ''),
    enabled: Boolean(id),
  });

const useRefreshOutbox = () => {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: keys.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.notificationLog.all });
  };
};

/** POST /v3/email-outbox/:id/resend. */
export const useResendEmail = () => {
  const refresh = useRefreshOutbox();
  return useMutation({ mutationFn: (id: string) => resendEmail(id), onSettled: refresh });
};

/** POST /v3/email-outbox/:id/discard. */
export const useDiscardEmail = () => {
  const refresh = useRefreshOutbox();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) => discardEmail(id, reason),
    onSettled: refresh,
  });
};
