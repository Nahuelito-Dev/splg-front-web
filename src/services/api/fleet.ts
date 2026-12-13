import { env } from '../../config/env';
import { toApiErrorFromBlob } from './errors';
import { idempotencyHeaders } from './idempotency';
import { resolveFileSource, type FileSource } from './fileSource';
import { http, toPage, toQuery, type Page, type PageParams } from './httpClient';
import type {
  AssignVehicleBody,
  CancelFleetTaskBody,
  CloseFleetTaskBody,
  CloseFleetTaskV2Body,
  CreateFleetPlanBody,
  CreateFleetTaskBody,
  DownloadLink,
  FleetDriverDocuments,
  FleetEmployeeExpirations,
  FleetExpirations,
  FleetPlan,
  FleetTask,
  FleetTaskV2,
  FleetTaskBoard,
  FleetTaskBoardCard,
  MoveFleetTaskBody,
  FleetTaskAttachment,
  FleetVehicleDocuments,
  Message,
  PayFleetTaskBody,
  UpdateFleetPlanBody,
  UpdateFleetTaskBody,
  VehicleAssignmentHistory,
  VehicleInUse,
} from './types';

/**
 * `UpdateFleetTaskDto` acepta `null` en sus campos opcionales para limpiarlos (confirmado
 * contra la API); el OpenAPI generado no lo declara porque el DTO no marca `nullable: true`.
 */
export type FleetTaskUpdateBody = { [K in keyof UpdateFleetTaskBody]: UpdateFleetTaskBody[K] | null };

/** GET /cars/:carId/documentation: la documentación de un vehículo (seguro, VTV, service) y si está inhabilitado. */
export const getCarDocuments = async (carId: string): Promise<FleetVehicleDocuments> => {
  const { data } = await http.get<FleetVehicleDocuments>(`/cars/${carId}/documentation`);
  return data;
};

/** GET /delivery/:id/documents: la documentación de un chofer (licencia) y si está inhabilitado. */
export const getDriverDocuments = async (deliveryId: string): Promise<FleetDriverDocuments> => {
  const { data } = await http.get<FleetDriverDocuments>(`/delivery/${deliveryId}/documents`);
  return data;
};

export interface FleetPlanFilters {
  subject?: FleetPlan['subject'];
  isActive?: boolean;
}

/** GET /fleet/plans: los planes de mantenimiento/habilitación de la distribuidora activa. */
export const listFleetPlans = async (filters: FleetPlanFilters = {}): Promise<FleetPlan[]> => {
  const { data } = await http.get<FleetPlan[]>('/fleet/plans', { params: filters });
  return data;
};

/** GET /fleet/plans/:id: un plan puntual (404 si no existe o es de otra distribuidora). */
export const getFleetPlan = async (id: string): Promise<FleetPlan> => {
  const { data } = await http.get<FleetPlan>(`/fleet/plans/${id}`);
  return data;
};

/** POST /fleet/plans (CU-105/140): alta de un plan de mantenimiento/habilitación. */
export const createFleetPlan = async (body: CreateFleetPlanBody): Promise<FleetPlan> => {
  const { data } = await http.post<FleetPlan>('/fleet/plans', body);
  return data;
};

/** PATCH /fleet/plans/:id: editarlo, o desactivarlo con `isActive: false` (no se borra). */
export const updateFleetPlan = async (id: string, body: UpdateFleetPlanBody): Promise<FleetPlan> => {
  const { data } = await http.patch<FleetPlan>(`/fleet/plans/${id}`, body);
  return data;
};

export interface FleetTaskFilters {
  status?: FleetTask['status'];
  carId?: string;
  deliveryId?: string;
  /** Busca en el nombre del plan, la categoría, el proveedor o el Nº de referencia. */
  term?: string;
  /** Sólo las tareas que generó este plan. */
  planId?: string;
}

/** GET /fleet/tasks: las tareas de la distribuidora, con filtros, paginadas (total en X-Total-Count). */
export const listFleetTasks = async (params: PageParams, filters: FleetTaskFilters = {}): Promise<Page<FleetTask>> =>
  toPage(await http.get<FleetTask[]>('/fleet/tasks', { params: { ...filters, ...toQuery(params) } }));

/** GET /fleet/tasks/:id: la ficha de una tarea puntual, con sus adjuntos. */
export const getFleetTask = async (id: string): Promise<FleetTaskV2> => {
  const { data } = await http.get<FleetTaskV2>(`/fleet/tasks/${id}`, { baseURL: env.apiUrlV3 });
  return data;
};

/** POST /v3/fleet/tasks/:id/pay: el costo de la tarea hecha sale de una caja de efectivo, banco o billetera. */
export const payFleetTask = async (id: string, body: PayFleetTaskBody, key: string): Promise<FleetTaskV2> => {
  const { data } = await http.post<FleetTaskV2>(`/fleet/tasks/${id}/pay`, body, {
    baseURL: env.apiUrlV3,
    headers: idempotencyHeaders(key),
  });
  return data;
};

/** POST /v3/fleet/tasks/:id/close: cierra la tarea y, con `payment`, la paga en el mismo acto. */
export const closeFleetTaskAndPay = async (
  id: string,
  body: CloseFleetTaskV2Body,
  key: string,
): Promise<FleetTaskV2> => {
  const { data } = await http.post<FleetTaskV2>(`/fleet/tasks/${id}/close`, body, {
    baseURL: env.apiUrlV3,
    headers: idempotencyHeaders(key),
  });
  return data;
};

/** POST /fleet/tasks: alta de una tarea de documentación contra un plan. */
export const createFleetTask = async (body: CreateFleetTaskBody): Promise<FleetTask> => {
  const { data } = await http.post<FleetTask>('/fleet/tasks', body);
  return data;
};

/** PATCH /fleet/tasks/:id: editar una tarea abierta (`null` limpia un campo opcional). */
export const updateFleetTask = async (id: string, body: FleetTaskUpdateBody): Promise<FleetTask> => {
  const { data } = await http.patch<FleetTask>(`/fleet/tasks/${id}`, body);
  return data;
};

/** PATCH /fleet/tasks/:id/close (CU-141): registrar que se hizo (o se renovó). */
export const closeFleetTask = async (id: string, body: CloseFleetTaskBody): Promise<FleetTask> => {
  const { data } = await http.patch<FleetTask>(`/fleet/tasks/${id}/close`, body);
  return data;
};

/** PATCH /fleet/tasks/:id/cancel: cancelar una tarea abierta. */
export const cancelFleetTask = async (id: string, body: CancelFleetTaskBody): Promise<FleetTask> => {
  const { data } = await http.patch<FleetTask>(`/fleet/tasks/${id}/cancel`, body);
  return data;
};

/**
 * GET /fleet/tasks/:id/attachments: los adjuntos de una tarea. La documentación del vehículo/chofer
 * (`getCarDocuments`/`getDriverDocuments`) no los trae: hay que pedirlos aparte.
 */
export const listFleetTaskAttachments = async (taskId: string): Promise<FleetTaskAttachment[]> => {
  const { data } = await http.get<FleetTaskAttachment[]>(`/fleet/tasks/${taskId}/attachments`);
  return data;
};

/**
 * POST /fleet/tasks/:id/attachments: sube un adjunto (póliza, VTV, licencia, comprobante).
 * Se fuerza el content-type de este pedido para que axios no intente mandar el FormData
 * como JSON (el cliente arranca con "application/json" por defecto); el boundary lo termina
 * poniendo el navegador.
 */
export const uploadFleetTaskAttachment = async (taskId: string, file: File): Promise<FleetTaskAttachment> => {
  const form = new FormData();
  form.append('file', file);
  const { data } = await http.post<FleetTaskAttachment>(`/fleet/tasks/${taskId}/attachments`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
};

/**
 * GET /fleet/tasks/:id/attachments/:attachmentId/download: el archivo, con su content-type
 * original. Si falla, el error también llega como blob (mismo `responseType` del pedido):
 * `toApiErrorFromBlob` lo lee para mostrar el mensaje real del back en vez de "Error 404".
 */
export const downloadFleetTaskAttachment = async (taskId: string, attachmentId: string): Promise<Blob> => {
  try {
    const { data } = await http.get<Blob>(`/fleet/tasks/${taskId}/attachments/${attachmentId}/download`, {
      responseType: 'blob',
    });
    return data;
  } catch (error) {
    throw await toApiErrorFromBlob(error);
  }
};

/**
 * GET /fleet/tasks/:id/attachments/:attachmentId/download?modo=url: la URL para bajar el adjunto. Con S3 es una
 * URL firmada que vence (`requiresAuth: false`); con el driver local, la ruta del propio back.
 */
export const getFleetTaskAttachmentLink = async (taskId: string, attachmentId: string): Promise<DownloadLink> => {
  const { data } = await http.get<DownloadLink>(`/fleet/tasks/${taskId}/attachments/${attachmentId}/download`, {
    params: { modo: 'url' },
  });
  return data;
};

/** El archivo de un adjunto, listo para abrir o guardar: URL firmada directa o blob autenticado según el driver. */
export const getFleetTaskAttachmentFile = async (taskId: string, attachmentId: string): Promise<FileSource> => {
  const source = await resolveFileSource(
    () => getFleetTaskAttachmentLink(taskId, attachmentId),
    () => downloadFleetTaskAttachment(taskId, attachmentId),
  );
  if (!source) throw new Error('El adjunto no tiene archivo');
  return source;
};

/** DELETE /fleet/tasks/:id/attachments/:attachmentId */
export const deleteFleetTaskAttachment = async (taskId: string, attachmentId: string): Promise<void> => {
  await http.delete(`/fleet/tasks/${taskId}/attachments/${attachmentId}`);
};

/** Qué parte trae el tablero de vencimientos y cómo se acota el personal (CU-187). */
export interface FleetExpirationFilters {
  subject?: 'vehicle' | 'employee';
  category?: FleetEmployeeExpirations['category'];
}

/**
 * GET /fleet/expirations (CU-139 y CU-187): lo vencido y lo que vence, agrupado por vehículo, por chofer y por
 * empleado. `subject` acota qué trae; `category` filtra al personal por la categoría de su puesto.
 */
export const getFleetExpirations = async (
  withinDays?: number,
  filters: FleetExpirationFilters = {},
): Promise<FleetExpirations> => {
  const { data } = await http.get<FleetExpirations>('/fleet/expirations', { params: { withinDays, ...filters } });
  return data;
};

/**
 * Qué vehículo usa cada chofer (decisión de nahue del 30/09, sección "Fleet · Vehicle in
 * use" del Swagger). La flota es de la distribuidora: cualquier chofer puede usar cualquiera
 * de sus vehículos; `PUT` cierra la asignación abierta anterior del chofer y la del vehículo.
 */

/**
 * GET /delivery/:id/vehicle: el vehículo en uso del chofer, o `null` si no tiene ninguno.
 * Sin vehículo, el back manda 200 con el cuerpo vacío (`Content-Length: 0`, confirmado
 * contra la API): axios lo parsea como `''`, no como `null` (no hay JSON para parsear).
 */
export const getVehicleInUse = async (deliveryId: string): Promise<VehicleInUse | null> => {
  const { data } = await http.get<VehicleInUse | ''>(`/delivery/${deliveryId}/vehicle`);
  return data || null;
};

/**
 * PUT /delivery/:id/vehicle: pone un vehículo en uso. 400 si está inhabilitado por
 * documentación vencida (CU-136/137); el mensaje real lo manda el back.
 */
export const assignVehicle = async (deliveryId: string, body: AssignVehicleBody): Promise<VehicleInUse> => {
  const { data } = await http.put<VehicleInUse>(`/delivery/${deliveryId}/vehicle`, body);
  return data;
};

/** DELETE /delivery/:id/vehicle: libera el vehículo en uso del chofer. */
export const releaseVehicle = async (deliveryId: string): Promise<Message> => {
  const { data } = await http.delete<Message>(`/delivery/${deliveryId}/vehicle`);
  return data;
};

/** GET /delivery/:id/vehicle-history: historial de vehículos de un chofer, más reciente primero. */
export const listVehicleAssignmentHistory = async (
  deliveryId: string,
  params: PageParams,
): Promise<Page<VehicleAssignmentHistory>> =>
  toPage(
    await http.get<VehicleAssignmentHistory[]>(`/delivery/${deliveryId}/vehicle-history`, {
      params: toQuery(params),
    }),
  );

/** GET /car/:id/assignments: historial de choferes que usaron un vehículo, más reciente primero. */
export const listCarAssignments = async (carId: string, params: PageParams): Promise<Page<VehicleAssignmentHistory>> =>
  toPage(
    await http.get<VehicleAssignmentHistory[]>(`/car/${carId}/assignments`, {
      params: toQuery(params),
    }),
  );

export interface FleetTaskBoardFilters {
  carId?: string;
  employeeId?: string;
  q?: string;
  category?: string;
  dueBefore?: string;
  doneSince?: string;
}

/** GET /v3/fleet/tasks/board: las tarjetas por columna (`flota.ver`). */
export const getFleetTaskBoard = async (filters: FleetTaskBoardFilters = {}): Promise<FleetTaskBoard> => {
  const { data } = await http.get<FleetTaskBoard>('/fleet/tasks/board', { params: filters, baseURL: env.apiUrlV3 });
  return data;
};

/** POST /v3/fleet/tasks/:id/move: cambia de columna o de lugar una tarjeta (`flota.gestionar`). */
export const moveFleetTask = async (id: string, body: MoveFleetTaskBody): Promise<FleetTaskBoardCard> => {
  const { data } = await http.post<FleetTaskBoardCard>(`/fleet/tasks/${id}/move`, body, { baseURL: env.apiUrlV3 });
  return data;
};
