import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

export type Role = 'employee' | 'manager'

export type UiState = {
  role: Role
  activeEmployeeId: string
  activeManagerId: string
  draftRequest: {
    locationId: string | null
    startDate: string
    endDate: string
    days: number
    reason: string
  }
  toasts: Array<{
    id: string
    kind: 'info' | 'success' | 'warning' | 'error'
    message: string
  }>
}

const initialState: UiState = {
  role: 'employee',
  activeEmployeeId: 'emp-001',
  activeManagerId: 'mgr-001',
  draftRequest: {
    locationId: null,
    startDate: '',
    endDate: '',
    days: 0,
    reason: '',
  },
  toasts: [],
}

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setRole(state, action: PayloadAction<Role>) {
      state.role = action.payload
    },
    setActiveEmployee(state, action: PayloadAction<string>) {
      state.activeEmployeeId = action.payload
    },
    setActiveManager(state, action: PayloadAction<string>) {
      state.activeManagerId = action.payload
    },
    updateDraft(
      state,
      action: PayloadAction<Partial<UiState['draftRequest']>>,
    ) {
      state.draftRequest = { ...state.draftRequest, ...action.payload }
    },
    clearDraft(state) {
      state.draftRequest = initialState.draftRequest
    },
    pushToast(state, action: PayloadAction<Omit<UiState['toasts'][number], 'id'>>) {
      state.toasts.push({
        id: `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ...action.payload,
      })
    },
    dismissToast(state, action: PayloadAction<string>) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload)
    },
  },
})

export const {
  setRole,
  setActiveEmployee,
  setActiveManager,
  updateDraft,
  clearDraft,
  pushToast,
  dismissToast,
} = uiSlice.actions

export const uiReducer = uiSlice.reducer
