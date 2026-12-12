import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mutate = vi.hoisted(() => vi.fn());
const warn = vi.hoisted(() => vi.fn());
const scope = vi.hoisted(() => ({ missing: '' }));

vi.mock('../services/queries/pdfs', () => ({ useDownloadPdf: () => ({ mutate, isPending: false }) }));
vi.mock('../utils/notifications', () => ({ notify: { warn, info: vi.fn(), error: vi.fn() } }));
vi.mock('./useSupportSession', () => ({
  useSupportScopeHint: (asked: string) => (asked === scope.missing ? 'sin alcance' : undefined),
}));

import { usePdfDownload } from './usePdfDownload';

afterEach(() => {
  vi.clearAllMocks();
});

describe('usePdfDownload en modo soporte', () => {
  const download = () => {
    const { result } = renderHook(() => usePdfDownload());
    act(() => result.current.download({} as never));
  };

  it('sin el alcance de archivos ni lo pide: la API respondería 403', () => {
    scope.missing = 'files';
    download();
    expect(mutate).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith('sin alcance');
  });

  it('el alcance de exportes no hace falta para un PDF', () => {
    scope.missing = 'exports';
    download();
    expect(mutate).toHaveBeenCalledTimes(1);
  });
});
