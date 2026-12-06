import type { LucideIcon } from 'lucide-react';
import type { PhotoKind } from '../../../services/api/photos';
import { Avatar } from './Avatar';
import { PersonAvatar } from './PersonAvatar';
import { PhotoThumb } from './PhotoThumb';

interface Props {
  title: string;
  subtitle?: string;
  /** Avatar con las iniciales de este nombre. */
  avatarName?: string;
  /** Ícono en un recuadro, para cosas que no son personas. */
  icon?: LucideIcon;
  /** El subtítulo es un id, una patente o un código: va en mono. */
  monoSubtitle?: boolean;
  /** Foto del back (`photoUrl`): reemplaza al avatar o al ícono; si no hay o no carga, queda lo de siempre. */
  photo?: { kind: PhotoKind; id: string; url: string | null | undefined; renewable?: boolean };
  /** Persona cuya foto no viene en la fila: se pide por id (usuario o legajo) y, sin foto, quedan las iniciales. */
  person?: { userId?: string | null; employeeId?: string | null; deliveryId?: string | null };
  /** El título no se corta: sigue en una segunda línea y, si igual no entra, el tooltip lo muestra completo. */
  wrapTitle?: boolean;
  /** El subtítulo cuenta una falla: va en rojo y, como se recorta, con su tooltip. */
  subtitleTone?: 'danger';
}

/** Primera columna de una tabla: qué es la fila, con su dato de referencia abajo. */
export const IdentityCell = ({
  title,
  subtitle,
  avatarName,
  icon: Icon,
  monoSubtitle = false,
  photo,
  person,
  wrapTitle = false,
  subtitleTone,
}: Props) => {
  const lead = (
    <>
      {avatarName &&
        (person && (person.userId || person.employeeId || person.deliveryId) ? (
          <PersonAvatar
            name={avatarName}
            userId={person.userId}
            employeeId={person.employeeId}
            deliveryId={person.deliveryId}
          />
        ) : (
          <Avatar name={avatarName} />
        ))}
      {Icon && (
        <span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-lg border border-outline-soft bg-bg text-ink-2">
          <Icon aria-hidden="true" className="h-4 w-4" strokeWidth={1.8} />
        </span>
      )}
    </>
  );
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {photo ? <PhotoThumb {...photo} fallback={lead} shape={avatarName ? 'circle' : 'square'} /> : lead}
      <span className="min-w-0 leading-tight">
        {wrapTitle ? (
          // Sin la clase `block`: las celdas y las tarjetas recortan con puntos suspensivos todo `.block`.
          <span className="line-clamp-2 whitespace-normal break-words font-semibold text-ink" title={title}>
            {title}
          </span>
        ) : (
          <span className="block truncate font-semibold text-ink">{title}</span>
        )}
        {subtitle && (
          <span
            className={`block truncate text-[11.5px] ${subtitleTone === 'danger' ? 'text-danger' : 'text-muted'} ${monoSubtitle ? 'font-mono' : ''}`}
            title={subtitleTone ? subtitle : undefined}
          >
            {subtitle}
          </span>
        )}
      </span>
    </div>
  );
};
