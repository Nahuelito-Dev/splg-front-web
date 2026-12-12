import { cx } from '../ui/cx';

interface Props {
  count: number;
  /** Qué cuenta el número, para quien usa lector de pantalla. */
  label: string;
  mini: boolean;
  active: boolean;
}

/** La insignia numérica de un ítem del menú lateral. */
export const NavBadge = ({ count, label, mini, active }: Props) => (
  <span
    className={cx(
      'rounded-full px-[7px] py-px text-[11px] font-semibold tabular-nums',
      mini ? 'absolute right-0.5 top-0.5 min-w-[16px] px-1 text-center text-[10px] leading-4' : 'ml-auto',
      active || mini ? 'bg-primary text-on-primary' : 'bg-white/[0.08] text-white',
    )}
    aria-label={label}
  >
    {count}
  </span>
);
