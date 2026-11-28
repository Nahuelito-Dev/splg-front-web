import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Checkbox } from './Field';

afterEach(cleanup);

describe('Checkbox', () => {
  it('la casilla sin pastilla no se achica cuando la etiqueta es larga', () => {
    render(<Checkbox label="Una etiqueta muy larga que ocupa varias líneas en una pantalla de 320 píxeles" />);
    expect(screen.getByRole('checkbox')).toHaveClass('shrink-0');
  });
});
