import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../services/api/errors';

const mocks = vi.hoisted(() => ({ enqueue: vi.fn(), close: vi.fn(), restore: vi.fn() }));
vi.mock('notistack', () => ({ enqueueSnackbar: mocks.enqueue, closeSnackbar: mocks.close }));
vi.mock('../../services/queries/users', () => ({ useRestoreUser: () => ({ mutate: mocks.restore }) }));
const notice = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../../utils/notifications', () => ({ notify: notice }));

import { useUndoRemoval } from './useUndoRemoval';

const Probe = () => {
  const offerUndo = useUndoRemoval();
  return (
    <button type="button" onClick={() => offerUndo('Chofer dado de baja', 'u-7', 'Ana Pérez')}>
      dar de baja
    </button>
  );
};

/** Dibuja el aviso que el hook le pasó a notistack. */
const showNotice = () => {
  fireEvent.click(screen.getByRole('button', { name: 'dar de baja' }));
  const [message, options] = mocks.enqueue.mock.calls[0] as [
    string,
    { variant: string; action: (key: string) => ReactNode },
  ];
  render(<>{options.action('k-1')}</>);
  return { message, options };
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Deshacer una baja de chofer o administrador', () => {
  it('el aviso de la baja ofrece Deshacer', () => {
    render(<Probe />);
    const { message, options } = showNotice();
    expect(message).toBe('Chofer dado de baja');
    expect(options.variant).toBe('success');
    expect(screen.getByRole('button', { name: 'Deshacer' })).toBeInTheDocument();
    expect(mocks.restore).not.toHaveBeenCalled();
  });

  it('Deshacer restaura la cuenta dada de baja y avisa que volvió', () => {
    mocks.restore.mockImplementation((_id: string, handlers: { onSuccess: () => void }) => handlers.onSuccess());
    render(<Probe />);
    showNotice();
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(mocks.close).toHaveBeenCalledWith('k-1');
    expect(mocks.restore).toHaveBeenCalledWith('u-7', expect.anything());
    expect(notice.success).toHaveBeenCalledWith(expect.stringContaining('Ana Pérez'));
  });

  it('si la API rechaza la restauración (tope del plan) muestra el error y no asume éxito', () => {
    const error = new ApiError(409, ['x'], 'PLAN_LIMIT_REACHED');
    mocks.restore.mockImplementation((_id: string, handlers: { onError: (e: unknown) => void }) =>
      handlers.onError(error),
    );
    render(<Probe />);
    showNotice();
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(notice.error).toHaveBeenCalledWith(error);
    expect(notice.success).not.toHaveBeenCalled();
  });
});
