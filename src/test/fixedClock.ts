import { afterEach, beforeEach, vi } from 'vitest';

/**
 * Día en el que se congela el reloj de una prueba que usa fechas fijas de 2026: no depende de qué día ni en qué zona se
 * corra. Las 12:00 UTC caen el mismo día en cualquier zona de UTC-11 a UTC+11.
 */
export const FIXED_NOW = new Date('2026-11-28T12:00:00Z');

/** Se importa por efecto: congela `Date` antes de cada prueba del archivo y lo suelta al terminar (los timers siguen reales). */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FIXED_NOW);
});

afterEach(() => {
  vi.useRealTimers();
});
