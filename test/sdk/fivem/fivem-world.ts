import { vi } from 'vitest'
import { createExportsFake, createSerializationFake, EmptyTableShape, installNatives, type ExportHandler, type NativeRecorder } from '@openmemorykit/core/testing'
import { CALL_DONE, KIT_RESOURCE, REPLY_EXPORT } from '@openmemorykit/ui/contract'

export const CONSUMER_RESOURCE = 'notes'
export const RESOURCE_STOP_EVENT = 'onResourceStop'
export const ResourceState = { Started: 'started', Stopping: 'stopping', Stopped: 'stopped' } as const
export const ONE_MINUTE = 60_000

const CLIENT_KEY = Symbol.for('omk_ui.sdk')

type EventHandler = (...args: readonly unknown[]) => unknown

export interface KitCall {
  readonly name: string
  readonly args: readonly unknown[]
}

export interface FivemWorld {
  readonly natives: NativeRecorder
  readonly lines: readonly string[]
  readonly kitCalls: readonly KitCall[]
  readonly exportRegistrations: readonly string[]
  readonly pendingImmediates: () => number
  invokedBy(resource: unknown): void
  kitStateIs(state: string): void
  advanceClock(milliseconds: number): void
  kitAnswers(name: string, handler: ExportHandler): void
  replyAs(resource: unknown, reply: unknown): unknown
  emit(event: string, ...args: readonly unknown[]): void
  runImmediates(): void
  restore(): void
}

function createEventRegistry(): { readonly on: (event: string, handler: EventHandler) => void; readonly emit: (event: string, args: readonly unknown[]) => void } {
  const handlers = new Map<string, EventHandler[]>()
  return {
    on: (event, handler) => void handlers.set(event, [...(handlers.get(event) ?? []), handler]),
    emit: (event, args) => (handlers.get(event) ?? []).forEach((handler) => handler(...args)),
  }
}

function installExports(exportsGlobal: unknown, registrations: string[], handlers: Map<string, ExportHandler>): void {
  const counting = new Proxy(exportsGlobal as (name: string, handler: ExportHandler) => void, {
    apply: (target, thisArgument, args: [string, ExportHandler]) => {
      registrations.push(args[0])
      handlers.set(...args)
      return Reflect.apply(target, thisArgument, args) as unknown
    },
  })
  Object.defineProperty(globalThis, 'exports', { configurable: true, writable: true, value: counting })
}

const KIT_EXPORTS_ANSWERING_DONE = ['openPanel', 'pushPanel', 'updatePanel', 'closePanel', 'resolveForm', 'confirm', 'notify', 'addRadialEntry', 'removeRadialEntry', 'showPrompt', 'hidePrompt']

export function createFivemWorld(): FivemWorld {
  const serialization = createSerializationFake(EmptyTableShape.Object)
  const exportsFake = createExportsFake(serialization, CONSUMER_RESOURCE)
  const ownExports = new Map<string, ExportHandler>()
  const events = createEventRegistry()
  const lines: string[] = []
  const kitCalls: KitCall[] = []
  const exportRegistrations: string[] = []
  const immediates: (() => void)[] = []
  let invoker: unknown = ''
  let kitState: string = ResourceState.Started
  let clock = 0
  const kitAnswers = (name: string, handler: ExportHandler): void =>
    exportsFake.register(KIT_RESOURCE, name, (...args: never[]) => {
      kitCalls.push({ name, args })
      return (handler as (...handlerArgs: readonly unknown[]) => unknown)(...args)
    })
  KIT_EXPORTS_ANSWERING_DONE.forEach((name) => kitAnswers(name, () => CALL_DONE))
  installExports(exportsFake.exports, exportRegistrations, ownExports)
  const consoleSpy = vi.spyOn(console, 'log').mockImplementation((line: unknown) => void lines.push(String(line)))
  const natives = installNatives({
    GetInvokingResource: () => invoker,
    GetResourceState: () => kitState,
    GetGameTimer: () => clock,
    on: (event: string, handler: EventHandler) => events.on(event, handler),
    setImmediate: (task: () => void) => void immediates.push(task),
  })
  return {
    natives,
    lines,
    kitCalls,
    exportRegistrations,
    pendingImmediates: () => immediates.length,
    invokedBy: (resource) => void (invoker = resource),
    kitStateIs: (state) => void (kitState = state),
    advanceClock: (milliseconds) => void (clock += milliseconds),
    kitAnswers,
    replyAs: (resource, reply) => {
      invoker = resource
      const replyExport = ownExports.get(REPLY_EXPORT) as ((crossedReply: unknown) => unknown) | undefined
      if (replyExport === undefined) throw new Error(`No ${REPLY_EXPORT} registered by ${CONSUMER_RESOURCE}`)
      return replyExport(serialization.cross(reply))
    },
    emit: (event, ...args) => events.emit(event, args),
    runImmediates: () => {
      for (let task = immediates.shift(); task !== undefined; task = immediates.shift()) task()
    },
    restore: () => {
      natives.restore()
      consoleSpy.mockRestore()
      Reflect.deleteProperty(globalThis, 'exports')
      Reflect.deleteProperty(globalThis, CLIENT_KEY)
    },
  }
}
