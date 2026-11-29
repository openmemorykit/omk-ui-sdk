import type { KitExport } from '@openmemorykit/ui/contract'
import type { UiClient } from '@openmemorykit/ui/sdk/core'
import { setup } from './fake-gateway'

export interface KitCallRecord {
  readonly name: string
  readonly args: readonly unknown[]
}

export interface ScenarioHost {
  readonly client: UiClient
  readonly answerWith: (name: KitExport, answer: unknown) => void
  readonly kitCalls: () => readonly KitCallRecord[]
  readonly warningKinds: () => readonly string[]
  readonly pendingTasks: () => number
  readonly runDeferred: () => void
  readonly reply: (reply: unknown) => void
  readonly forgedReply: (reply: unknown) => void
  readonly kitStopped: () => void
  readonly kitReady: () => void
  readonly dispose: () => void
}

const FORGED_REPLIES_NEVER_REACH_THE_CORE = (): void => undefined

export function createCoreHost(): ScenarioHost {
  const { gateway, client } = setup()
  return {
    client,
    answerWith: (name, answer) => gateway.answerWith(name, () => answer),
    kitCalls: () => gateway.calls.map(({ name, args }) => ({ name, args })),
    warningKinds: () => gateway.warnings.map((warning) => warning.kind),
    pendingTasks: gateway.pendingTasks,
    runDeferred: gateway.flushDeferred,
    reply: gateway.emitReply,
    forgedReply: FORGED_REPLIES_NEVER_REACH_THE_CORE,
    kitStopped: gateway.emitStopped,
    kitReady: gateway.emitReady,
    dispose: () => undefined,
  }
}
