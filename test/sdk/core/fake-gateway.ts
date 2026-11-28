import { CALL_DONE, ContractVersion, IconName, ItemKind, PanelKind, type FormPanel, type MenuPanel, type RadialEntry } from '@openmemorykit/ui/contract'
import { createUiClientCore, type KitGateway, type SdkWarning, type UiClient } from '@openmemorykit/ui/sdk/core'

type CallName = Parameters<KitGateway['call']>[0]

export interface RecordedCall {
  readonly name: CallName
  readonly args: readonly unknown[]
}

export interface FakeGateway extends KitGateway {
  readonly calls: readonly RecordedCall[]
  readonly warnings: SdkWarning[]
  readonly pendingTasks: () => number
  readonly answerWith: (name: CallName, produce: () => unknown) => void
  readonly emitReply: (reply: unknown) => void
  readonly emitReady: () => void
  readonly emitStopped: () => void
  readonly flushDeferred: () => void
}

export function createFakeGateway(): FakeGateway {
  const calls: RecordedCall[] = []
  const warnings: SdkWarning[] = []
  const tasks: (() => void)[] = []
  const answers = new Map<CallName, () => unknown>()
  const replyListeners: ((reply: unknown) => void)[] = []
  const readyListeners: (() => void)[] = []
  const stoppedListeners: (() => void)[] = []
  return {
    calls,
    warnings,
    pendingTasks: () => tasks.length,
    answerWith: (name, produce) => void answers.set(name, produce),
    call: (name, args) => {
      calls.push({ name, args })
      return (answers.get(name) ?? (() => CALL_DONE))()
    },
    onReply: (listener) => void replyListeners.push(listener),
    onKitReady: (listener) => void readyListeners.push(listener),
    onKitStopped: (listener) => void stoppedListeners.push(listener),
    defer: (task) => void tasks.push(task),
    warn: (warning) => void warnings.push(warning),
    emitReply: (reply) => replyListeners.forEach((listener) => listener(reply)),
    emitReady: () => readyListeners.forEach((listener) => listener()),
    emitStopped: () => stoppedListeners.forEach((listener) => listener()),
    flushDeferred: () => {
      for (let task = tasks.shift(); task !== undefined; task = tasks.shift()) task()
    },
  }
}

export function menuPanel(id = 'main'): MenuPanel {
  return { version: ContractVersion.V1, kind: PanelKind.Menu, id, title: 'Main', items: [{ kind: ItemKind.Link, id: 'next', label: 'Next' }] }
}

export function formPanel(id = 'add'): FormPanel {
  return {
    version: ContractVersion.V1,
    kind: PanelKind.Form,
    id,
    title: 'Add',
    submitLabel: 'Send',
    items: [{ kind: ItemKind.Text, id: 'name', label: 'Name', value: '', maxLength: 20 }],
  }
}

export function radialEntry(id = 'tools'): RadialEntry {
  return { version: ContractVersion.V1, id, label: 'Tools', description: 'About tools', icon: IconName.Settings }
}

export interface Setup {
  readonly gateway: FakeGateway
  readonly client: UiClient
}

export function setup(): Setup {
  const gateway = createFakeGateway()
  return { gateway, client: createUiClientCore(gateway) }
}
