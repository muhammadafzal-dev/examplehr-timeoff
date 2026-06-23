import { setupWorker } from 'msw/browser'
import { defaultHandlers } from './msw-handlers'

export const worker = setupWorker(...defaultHandlers())
