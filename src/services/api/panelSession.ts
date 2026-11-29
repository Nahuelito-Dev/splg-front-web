/**
 * Sesión única del panel: la API abre una sola sesión por cuenta (gana el último ingreso). El `sessionId` que devuelve
 * `POST /v3/auth/session` se guarda por navegador (localStorage: las pestañas comparten sesión) y viaja en cada pedido
 * como `X-Session-Id` y en el handshake del socket.
 */
export const SESSION_ID_KEY = 'sessionId';
/** Motivo de la última salida forzada: lo lee la pestaña que se entera por el evento `storage`. */
export const SESSION_NOTICE_KEY = 'sessionNotice';
export const SESSION_ID_HEADER = 'X-Session-Id';

export const SESSION_REPLACED_CODE = 'SESSION_REPLACED';
export const SESSION_CLOSED_CODE = 'SESSION_CLOSED';
/** 503 de `session` y `logout`: la API no pudo asegurar la caché y no aplicó nada; se reintenta. */
export const SESSION_CACHE_UNAVAILABLE_CODE = 'SESSION_CACHE_UNAVAILABLE';
export const SESSION_OPEN_RETRY_MESSAGE = 'No pudimos abrir tu sesión, probá de nuevo';

/** Códigos 401 con los que la API dice que esta sesión ya no sirve. */
export const SESSION_LOST_CODES: ReadonlySet<string> = new Set([
  SESSION_REPLACED_CODE,
  SESSION_CLOSED_CODE,
  'SESSION_INVALID',
  'SESSION_REQUIRED',
]);

export const SESSION_REPLACED_MESSAGE = 'Tu sesión se abrió en otro lugar';
export const SESSION_CLOSED_MESSAGE = 'Tu sesión se cerró';

export const isSessionLostCode = (code: unknown): code is string =>
  typeof code === 'string' && SESSION_LOST_CODES.has(code);

/** El aviso del login según el código de la API. */
export const sessionLostMessage = (code: string): string =>
  code === SESSION_REPLACED_CODE ? SESSION_REPLACED_MESSAGE : SESSION_CLOSED_MESSAGE;

export const getSessionId = (): string | null => localStorage.getItem(SESSION_ID_KEY);

export const setSessionId = (sessionId: string): void => {
  localStorage.removeItem(SESSION_NOTICE_KEY);
  // Sin reescribir el mismo valor: otra pestaña con la misma sesión no recibe un evento de más.
  if (getSessionId() !== sessionId) localStorage.setItem(SESSION_ID_KEY, sessionId);
};

export const clearSessionId = (): void => localStorage.removeItem(SESSION_ID_KEY);

/** Deja el motivo y borra el `sessionId`: las demás pestañas del navegador salen con ese aviso. */
export const markSessionLost = (message: string): void => {
  localStorage.setItem(SESSION_NOTICE_KEY, message);
  clearSessionId();
};

export const readSessionNotice = (): string | null => localStorage.getItem(SESSION_NOTICE_KEY);

/**
 * Apertura de sesión en curso (`POST /v3/auth/session` al ingresar o al recargar con Firebase activo). Mientras
 * dura, los pedidos autenticados que todavía no tienen `sessionId` la esperan: si salieran sin `X-Session-Id`, la
 * API los rechaza con `SESSION_REQUIRED` y el panel cerraría una sesión que se estaba abriendo.
 */
let apertura: Promise<void> | null = null;

export const trackSessionOpening = <T>(abrir: Promise<T>): Promise<T> => {
  const actual = abrir.then(
    () => undefined,
    () => undefined,
  );
  apertura = actual;
  void actual.finally(() => {
    if (apertura === actual) apertura = null;
  });
  return abrir;
};

/** Espera la apertura en curso, como mucho `topeMs`; sin apertura en curso resuelve en el acto. */
export const waitForSessionOpening = async (topeMs = 15_000): Promise<void> => {
  const enCurso = apertura;
  if (!enCurso) return;
  let corte: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    enCurso,
    new Promise<void>((resolve) => {
      corte = setTimeout(resolve, topeMs);
    }),
  ]);
  if (corte) clearTimeout(corte);
};
