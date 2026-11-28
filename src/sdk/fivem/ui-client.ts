import { createUiClientCore, type UiClient } from '../core'
import { createFivemGateway } from './fivem-gateway'

const CLIENT_KEY = Symbol.for('omk_ui.sdk')

type ClientHolder = typeof globalThis & { [CLIENT_KEY]?: UiClient }

export function createUiClient(): UiClient {
  const holder: ClientHolder = globalThis
  const existing = holder[CLIENT_KEY]
  if (existing !== undefined) return existing
  const client = createUiClientCore(createFivemGateway())
  holder[CLIENT_KEY] = client
  return client
}
