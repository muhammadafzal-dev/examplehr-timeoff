import { combineReducers, configureStore } from '@reduxjs/toolkit'
import {
  FLUSH,
  PAUSE,
  PERSIST,
  persistReducer,
  persistStore,
  PURGE,
  REGISTER,
  REHYDRATE,
} from 'redux-persist'
import type { Persistor } from 'redux-persist'
import storage from 'redux-persist/lib/storage'
import createNoopStorage from './noop-storage'
import { uiReducer } from './ui-slice'

const isBrowser = typeof window !== 'undefined'

const persistedUi = persistReducer(
  {
    key: 'examplehr.ui',
    version: 1,
    storage: isBrowser ? storage : createNoopStorage(),
    whitelist: ['role', 'activeEmployeeId', 'activeManagerId'],
  },
  uiReducer,
)

const rootReducer = combineReducers({
  ui: persistedUi,
})

export function makeStore() {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({
        serializableCheck: {
          ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
        },
      }),
  })
  const persistor: Persistor = persistStore(store)
  return { store, persistor }
}

export type AppStore = ReturnType<typeof makeStore>['store']
export type RootState = ReturnType<AppStore['getState']>
export type AppDispatch = AppStore['dispatch']
