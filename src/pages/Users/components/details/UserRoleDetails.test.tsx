import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import type { User } from '../../../../services/api/types';
import { UserRoleDetails } from './UserRoleDetails';

afterEach(cleanup);

const driver = (delivery: Record<string, unknown>) =>
  ({
    user_id: 'u-1',
    role: { type: 'delivery' },
    delivery: { delivery_id: 'd-1', calification: 4, balance: 0, validated: true, ...delivery },
  }) as unknown as User;

const show = (user: User) =>
  render(
    <MemoryRouter>
      <UserRoleDetails user={user} />
    </MemoryRouter>,
  );

describe('UserRoleDetails: chofer', () => {
  it('«Disponibilidad» sale de si está en línea, no de la habilitación', () => {
    show(driver({ isEnabled: true, isAvailable: false }));
    expect(screen.getByText('Desconectado')).toBeInTheDocument();
    expect(screen.queryByText('Conectado')).not.toBeInTheDocument();
  });

  it('un chofer en línea figura conectado', () => {
    show(driver({ isEnabled: true, isAvailable: true }));
    expect(screen.getByText('Conectado')).toBeInTheDocument();
  });
});
