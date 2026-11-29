import { env } from '../../config/env';
import { http, toQuery, type Page, type PageParams } from './httpClient';
import type { paths } from './schema';
import type {
  BloqueoDeUsuario,
  CheckUserExistsBody,
  ListadoDeUsuarios,
  Message,
  RemovedUserItem,
  RemovedUsersPage,
  UpdateUserBody,
  User,
  UsuarioExiste,
} from './types';

/** Tipos de rol que acepta `?role=` de GET /users. */
export type UserRoleFilter = NonNullable<NonNullable<paths['/api/v1/users']['get']['parameters']['query']>['role']>;

/** GET /users: paginados, con búsqueda por término y filtro opcional por tipo de rol (total real de la API). */
export const listUsers = async (params: PageParams, search?: string, role?: UserRoleFilter): Promise<Page<User>> => {
  const { data } = await http.get<ListadoDeUsuarios>('/users', {
    params: { ...toQuery(params), term: search || undefined, role },
  });
  return { rows: data.users, total: data.maxUsers };
};

/** GET /users/:id: la ficha de un usuario, con su rol (cliente, chofer o admin). */
export const getUser = async (id: string): Promise<User> => {
  const { data } = await http.get<User>(`/users/${id}`);
  return data;
};

/** GET /users/email/:email: la cuenta de la propia sesión (el panel sólo conoce su correo). */
export const getUserByEmail = async (email: string): Promise<User> => {
  const { data } = await http.get<User>(`/users/email/${encodeURIComponent(email)}`, { skipSupportSession: true });
  return data;
};

/**
 * PATCH /users/:id con sólo los campos que acepta la API (nombre, teléfono,
 * foto, bloqueo y contraseña nueva). Lo de la cuenta de un cliente es sólo del
 * administrador general: la API responde 403 a un admin de empresa. La usa
 * también la página de Clientes: no cambiar la firma.
 */
export const updateUserAccount = async (userId: string, changes: UpdateUserBody): Promise<User> => {
  const { data } = await http.patch<User>(`/users/${userId}`, changes);
  return data;
};

/** PATCH /users/:id/block: bloquea o habilita la cuenta. */
export const blockUser = async (userId: string, block: boolean): Promise<BloqueoDeUsuario> => {
  const { data } = await http.patch<BloqueoDeUsuario>(`/users/${userId}/block`, { block });
  return data;
};

/** DELETE /users/:id: baja lógica de la cuenta. */
export const deleteUser = async (id: string): Promise<Message> => {
  const { data } = await http.delete<Message>(`/users/${id}`);
  return data;
};

/**
 * GET /users/phone/:phoneNumber: busca una cuenta por teléfono en formato
 * E.164. Devuelve `null` si nadie lo tiene (la API contesta 200 con el cuerpo
 * vacío, no 404).
 */
export const getUserByPhone = async (phoneNumber: string): Promise<User | null> => {
  const { data } = await http.get<User>(`/users/phone/${encodeURIComponent(phoneNumber)}`);
  return data && 'user_id' in data ? data : null;
};

/**
 * POST /users/check-exists: para validar en vivo, antes de enviar un alta, si
 * el correo o el teléfono ya tienen cuenta. Sólo booleanos: no devuelve datos
 * de la cuenta (a diferencia de `GET /users/:email`, que por eso se dio de
 * baja).
 */
export const checkUserExists = async (body: CheckUserExistsBody): Promise<UsuarioExiste> => {
  const { data } = await http.post<UsuarioExiste>('/users/check-exists', body);
  return data;
};

/**
 * POST /v3/users/:id/restore: deshace la baja de un chofer o de un administrador de la empresa (vuelve la cuenta, sus
 * perfiles, el legajo y la cuenta de acceso). 403 si es un cliente o una cuenta que la empresa no restaura, 409 si no
 * está de baja o el plan ya está en su tope, 503 si el servicio de ingreso no responde.
 */
export const restoreUser = async (id: string): Promise<User> => {
  const { data } = await http.post<User>(`/users/${id}/restore`, undefined, { baseURL: env.apiUrlV3 });
  return data;
};

/** Los roles que tienen baja restaurable (`?role=` de GET /v3/users/removed). */
export type RemovedUserRole = RemovedUserItem['role'];

/**
 * Un item de las bajas con los textos ya normalizados: la API los declara abiertos (`fullName`, `email`…) y acá son
 * texto o `null`.
 */
export type RemovedUser = Omit<
  RemovedUserItem,
  'fullName' | 'email' | 'phoneNumber' | 'photoUrl' | 'employeeId' | 'restoreBlockedReason' | 'removedBy'
> & {
  fullName: string | null;
  email: string | null;
  phoneNumber: string | null;
  photoUrl: string | null;
  employeeId: string | null;
  restoreBlockedReason: string | null;
  removedBy: { id: string; fullName: string | null } | null;
};

export interface RemovedUsersQuery {
  /** Página desde 1. */
  page: number;
  limit: number;
  search?: string;
  role?: RemovedUserRole;
}

const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);

/**
 * GET /v3/users/removed: los choferes y administradores de la empresa dados de baja, paginados. 403 si la sesión no
 * puede ver ese rol (`personal.gestionar` para choferes, `administradores.gestionar` para administradores).
 */
export const listRemovedUsers = async ({
  page,
  limit,
  search,
  role,
}: RemovedUsersQuery): Promise<{ items: RemovedUser[]; total: number }> => {
  const { data } = await http.get<RemovedUsersPage>('/users/removed', {
    baseURL: env.apiUrlV3,
    params: { page, limit, search: search || undefined, role },
  });
  return {
    total: data.total,
    items: data.items.map((item) => ({
      ...item,
      fullName: text(item.fullName),
      email: text(item.email),
      phoneNumber: text(item.phoneNumber),
      photoUrl: text(item.photoUrl),
      employeeId: text(item.employeeId),
      restoreBlockedReason: text(item.restoreBlockedReason),
      removedBy: item.removedBy ? { id: item.removedBy.id, fullName: text(item.removedBy.fullName) } : null,
    })),
  };
};
