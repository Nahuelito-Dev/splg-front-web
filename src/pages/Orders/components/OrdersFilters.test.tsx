import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OrdersFilters } from './OrdersFilters';
import { isInvertedRange } from './ordersFilterValues';

afterEach(cleanup);

describe('rango de fechas de Pedidos', () => {
  it('detecta un rango invertido y acepta uno de un solo día', () => {
    expect(isInvertedRange({ from: '2026-09-10', to: '2026-09-01' })).toBe(true);
    expect(isInvertedRange({ from: '2026-09-15', to: '2026-09-15' })).toBe(false);
    expect(isInvertedRange({ from: '2026-09-15', to: '' })).toBe(false);
  });

  it('avisa cuando el rango de la URL viene invertido', () => {
    render(
      <OrdersFilters
        values={{ search: '', payment: '', awaitingAdmin: false, from: '2026-09-10', to: '2026-09-01' }}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByText('Tiene que ser igual o posterior a «Desde»')).toBeInTheDocument();
  });
});

describe('filtro por estado de cobro', () => {
  const base = { search: '', payment: '' as const, awaitingAdmin: false, from: '', to: '' };

  it('ofrece todos los estados de cobro en castellano', () => {
    render(<OrdersFilters values={base} onChange={vi.fn()} />);
    const select = screen.getByLabelText('Cobro');
    expect(Array.from((select as HTMLSelectElement).options).map((o) => o.text)).toEqual([
      'Todos los cobros',
      'Pendiente',
      'Cobrado',
      'Impago',
      'Pérdida',
      'Rechazado / no recibida',
    ]);
  });

  it('elegir un estado lo manda sin tocar el resto de los filtros', () => {
    const onChange = vi.fn();
    render(<OrdersFilters values={{ ...base, search: 'ana' }} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Cobro'), { target: { value: 'unpaid' } });
    expect(onChange).toHaveBeenCalledWith({ ...base, search: 'ana', payment: 'unpaid' });
  });
});

describe('filtro «Esperando al admin»', () => {
  const base = { search: '', payment: '' as const, awaitingAdmin: false, from: '', to: '' };

  it('la casilla refleja el filtro y marcarla lo manda sin tocar el resto', () => {
    const onChange = vi.fn();
    render(<OrdersFilters values={{ ...base, search: 'ana' }} onChange={onChange} />);
    const casilla = screen.getByRole('checkbox', { name: /Esperando al admin/ });
    expect(casilla).not.toBeChecked();
    fireEvent.click(casilla);
    expect(onChange).toHaveBeenCalledWith({ ...base, search: 'ana', awaitingAdmin: true });
  });

  it('con el filtro puesto la casilla viene marcada y se puede sacar', () => {
    const onChange = vi.fn();
    render(<OrdersFilters values={{ ...base, awaitingAdmin: true }} onChange={onChange} />);
    const casilla = screen.getByRole('checkbox', { name: /Esperando al admin/ });
    expect(casilla).toBeChecked();
    fireEvent.click(casilla);
    expect(onChange).toHaveBeenCalledWith({ ...base, awaitingAdmin: false });
  });
});
