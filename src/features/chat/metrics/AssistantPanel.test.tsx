import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { AssistantMetrics } from '../../../services/api/types';
import { AssistantPanel } from './AssistantPanel';

afterEach(cleanup);

const LONG = 'El cliente pidió hablar con una persona sobre un reclamo de una entrega que no llegó nunca a destino';

const assistant: AssistantMetrics = {
  aiReplies: 12,
  conversationsAttended: 5,
  handoffs: 3,
  closedWithAssistant: 4,
  resolvedWithoutHuman: 2,
  resolvedWithoutHumanRate: 0.5,
  handoffReasons: [
    { reason: 'long', label: LONG, count: 2 },
    { reason: 'short', label: 'Pidió una persona', count: 1 },
  ],
} as AssistantMetrics;

describe('AssistantPanel: motivos de derivación en pantallas angostas', () => {
  it('la lista y cada fila fijan la columna en minmax(0,1fr), así la barra ocupa el ancho disponible y no el del texto', () => {
    render(<AssistantPanel assistant={assistant} audience="los clientes" />);
    const list = screen.getByRole('list', { name: 'Motivos de derivación' });
    expect(list).toHaveClass('grid-cols-[minmax(0,1fr)]');
    for (const row of screen.getAllByRole('listitem')) {
      expect(row).toHaveClass('grid-cols-[minmax(0,1fr)]', 'min-w-0');
    }
  });

  it('el motivo largo se trunca en una línea y el número no se achica', () => {
    render(<AssistantPanel assistant={assistant} audience="los clientes" />);
    const label = screen.getAllByText(LONG)[0];
    expect(label).toHaveClass('min-w-0', 'truncate');
    expect(label.nextElementSibling).toHaveClass('shrink-0');
  });
});
