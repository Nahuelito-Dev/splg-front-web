import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { supportMode } from '../../../services/api/supportMode';
import { ApproximateLocationBadge, ApproximateLocationText } from './ApproximateLocation';

const enter = (scope: string[]) => {
  supportMode.reset();
  supportMode.update({ id: 's-1', status: 'active', scope, distributorName: 'Gas Norte' } as never);
};

afterEach(() => {
  cleanup();
  supportMode.reset();
});

describe('ubicaciones en modo soporte', () => {
  it('sin «Datos personales» avisa que son aproximadas', () => {
    enter([]);
    render(
      <>
        <ApproximateLocationBadge />
        <ApproximateLocationText />
      </>,
    );
    expect(screen.getByText('Ubicaciones aproximadas')).toBeInTheDocument();
    expect(screen.getByText('(ubicación aproximada)')).toBeInTheDocument();
  });

  it('con el alcance, o fuera del modo soporte, no dice nada', () => {
    enter(['personal_data']);
    const { container, rerender } = render(<ApproximateLocationBadge />);
    expect(container).toBeEmptyDOMElement();
    supportMode.reset();
    rerender(<ApproximateLocationText />);
    expect(container).toBeEmptyDOMElement();
  });
});
