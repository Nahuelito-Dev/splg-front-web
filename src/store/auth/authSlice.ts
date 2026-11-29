import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

/** `checking`: validando la sesión contra Firebase y la API al abrir el panel. */
type AuthStatus = 'checking' | 'authenticated' | 'not-authenticated';

interface AuthState {
  status: AuthStatus;
  uid: string | null;
  /** Id interno del usuario en la API (`user_id`), distinto del uid de Firebase. */
  userId: string | null;
  email: string | null;
  displayName: string | null;
  fullName: string | null;
  photoUrl: string | null;
  /** `admin` o `super_admin`: son los únicos roles que entran al panel. */
  role: string | null;
  errorMessage: string | null;
  /** La plataforma suspendió la empresa de este admin (403 `COMPANY_SUSPENDED` o aviso del socket): el panel lo dice. */
  companySuspended: boolean;
  /** `uid` de la cuenta que originó el aviso: el de otra cuenta que ingresa en el mismo navegador no lo hereda. */
  companySuspendedFor: string | null;
}

export interface LoginPayload {
  uid: string | null;
  userId?: string | null;
  email: string | null;
  fullName: string | null;
  role: string | null;
  displayName?: string | null;
  photoUrl?: string | null;
}

export interface LogoutPayload {
  errorMessage?: string | null;
}

const initialState: AuthState = {
  status: 'checking',
  uid: null,
  userId: null,
  email: null,
  displayName: null,
  fullName: null,
  photoUrl: null,
  role: null,
  errorMessage: null,
  companySuspended: false,
  companySuspendedFor: null,
};

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    login: (state, { payload }: PayloadAction<LoginPayload>) => {
      state.status = 'authenticated';
      state.uid = payload.uid;
      state.userId = payload.userId ?? null;
      state.email = payload.email;
      state.role = payload.role;
      state.fullName = payload.fullName;
      state.displayName = payload.displayName ?? null;
      state.photoUrl = payload.photoUrl ?? null;
      state.errorMessage = null;
      // El aviso es de la cuenta que lo originó: otra que ingresa (sin cierre de sesión en el medio) arranca limpia.
      if (state.companySuspendedFor !== payload.uid) {
        state.companySuspended = false;
        state.companySuspendedFor = null;
      }
    },
    logOut: (state, { payload }: PayloadAction<LogoutPayload | undefined>) => {
      state.status = 'not-authenticated';
      state.uid = null;
      state.userId = null;
      state.email = null;
      state.role = null;
      state.displayName = null;
      state.fullName = null;
      state.photoUrl = null;
      state.errorMessage = payload?.errorMessage ?? null;
      state.companySuspended = false;
      state.companySuspendedFor = null;
    },
    companySuspended: (state) => {
      state.companySuspended = true;
      state.companySuspendedFor = state.uid;
    },
    companyReactivated: (state) => {
      state.companySuspended = false;
      state.companySuspendedFor = null;
    },
    checkingCredentials: (state) => {
      state.status = 'checking';
    },
    finishCheckingCredentials: (state) => {
      state.status = 'authenticated';
    },
  },
});

export const { login, logOut, checkingCredentials, finishCheckingCredentials, companySuspended, companyReactivated } =
  authSlice.actions;
