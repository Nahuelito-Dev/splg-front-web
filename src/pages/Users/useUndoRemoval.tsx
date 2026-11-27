import { useCallback } from 'react';
import { closeSnackbar, enqueueSnackbar } from 'notistack';
import { useRestoreUser } from '../../services/queries/users';
import { notify } from '../../utils/notifications';

const UNDO_WINDOW_MS = 12_000;

/**
 * Tras dar de baja a un chofer o a un administrador, el aviso ofrece «Deshacer»: restaura la cuenta
 * (`POST /v3/users/:id/restore`). Es el único momento en que el panel tiene el id de la cuenta dada de baja: la API ya
 * no la lista ni la devuelve por id. Un cliente no se restaura (403 `CUSTOMER_RESTORE_NOT_ALLOWED`): no lleva el aviso.
 */
export const useUndoRemoval = () => {
  const { mutate: restore } = useRestoreUser();
  return useCallback(
    (message: string, userId: string, name: string) => {
      enqueueSnackbar(message, {
        variant: 'success',
        autoHideDuration: UNDO_WINDOW_MS,
        action: (key) => (
          <button
            type="button"
            className="mr-2 rounded px-2 py-1 text-sm font-semibold underline underline-offset-2 focus-visible:outline focus-visible:outline-2"
            onClick={() => {
              closeSnackbar(key);
              restore(userId, {
                onSuccess: () => notify.success(`${name} volvió: su cuenta quedó restaurada`),
                onError: notify.error,
              });
            }}
          >
            Deshacer
          </button>
        ),
      });
    },
    [restore],
  );
};
