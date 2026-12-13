import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { expect, it } from 'vitest';
import { LeadLink } from './LeadLink';

const Where = () => {
  const { pathname, search } = useLocation();
  return <p>{pathname + search}</p>;
};

it('el enlace del correo abre el listado con la ficha del lead', () => {
  render(
    <MemoryRouter initialEntries={['/platform/leads/l-1']}>
      <Routes>
        <Route path="/platform/leads" element={<Where />} />
        <Route path="/platform/leads/:id" element={<LeadLink />} />
      </Routes>
    </MemoryRouter>,
  );
  expect(screen.getByText('/platform/leads?lead=l-1')).toBeInTheDocument();
});
