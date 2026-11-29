import { KIT_READY_EVENT, KIT_RESOURCE, type KitExport } from '@openmemorykit/ui/contract'
import { SdkWarningKind } from '@openmemorykit/ui/sdk/core'
import { createUiClient } from '@openmemorykit/ui/sdk'
import type { ScenarioHost } from '../core/scenario-host'
import { createFivemWorld, RESOURCE_STOP_EVENT } from './fivem-world'

const FORGER = 'cheat'
const WARNING_LINE = /^\[omk_ui sdk\] (\w+): /
const ENGINE = null

function warningKindOf(line: string): string | undefined {
  const kind = WARNING_LINE.exec(line)?.[1]
  return kind !== undefined && (Object.values(SdkWarningKind) as readonly string[]).includes(kind) ? kind : undefined
}

export function createFivemHost(): ScenarioHost {
  const world = createFivemWorld()
  return {
    client: createUiClient(),
    answerWith: (name: KitExport, answer) => world.kitAnswers(name, () => answer),
    kitCalls: () => world.kitCalls,
    warningKinds: () => world.lines.flatMap((line) => warningKindOf(line) ?? []),
    pendingTasks: world.pendingImmediates,
    runDeferred: () => world.runImmediates(),
    reply: (reply) => void world.replyAs(KIT_RESOURCE, reply),
    forgedReply: (reply) => void world.replyAs(FORGER, reply),
    kitStopped: () => {
      world.invokedBy(ENGINE)
      world.emit(RESOURCE_STOP_EVENT, KIT_RESOURCE)
    },
    kitReady: () => {
      world.invokedBy(KIT_RESOURCE)
      world.emit(KIT_READY_EVENT)
    },
    dispose: () => world.restore(),
  }
}
