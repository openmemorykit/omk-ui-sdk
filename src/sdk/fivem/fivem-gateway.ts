import { KIT_READY_EVENT, KIT_RESOURCE, REPLY_EXPORT } from '../../contract'
import type { KitGateway } from '../core'
import { createForgedCallLimiter, type ForgedCallLimiter } from './forged-call-limiter'
import { warningLine } from './warning-line'

export const RESOURCE_STOP_EVENT = 'onResourceStop'
export const ResourceState = { Stopping: 'stopping', Stopped: 'stopped' } as const
const KIT_STOP_STATES: readonly string[] = [ResourceState.Stopping, ResourceState.Stopped]

type KitExportFunction = (...args: readonly unknown[]) => unknown

function kitExport(name: string): KitExportFunction | undefined {
  const kitExports = globalThis.exports[KIT_RESOURCE] as Readonly<Record<string, KitExportFunction | undefined>>
  return kitExports[name]
}

function printLine(line: string): void {
  console.log(line)
}

function fromKitOnly(event: string, forgedCalls: ForgedCallLimiter, listener: (payload: unknown) => void): (payload: unknown) => undefined {
  return (payload) => {
    const caller: unknown = GetInvokingResource()
    if (caller === KIT_RESOURCE) listener(payload)
    else forgedCalls.report(event, caller)
    return undefined
  }
}

function onKitStop(forgedCalls: ForgedCallLimiter, listener: () => void): (resourceName: unknown) => void {
  return (resourceName) => {
    if (resourceName !== KIT_RESOURCE) return
    if (KIT_STOP_STATES.includes(GetResourceState(KIT_RESOURCE))) listener()
    else forgedCalls.report(RESOURCE_STOP_EVENT, GetInvokingResource())
  }
}

export function createFivemGateway(): KitGateway {
  const forgedCalls = createForgedCallLimiter(() => GetGameTimer(), printLine)
  return {
    call: (name, args) => {
      const target = kitExport(name)
      if (target === undefined) throw new Error(`No export ${name} in resource ${KIT_RESOURCE}`)
      return target(...args)
    },
    onReply: (listener) => globalThis.exports(REPLY_EXPORT, fromKitOnly(REPLY_EXPORT, forgedCalls, listener)),
    onKitReady: (listener) => on(KIT_READY_EVENT, fromKitOnly(KIT_READY_EVENT, forgedCalls, () => listener())),
    onKitStopped: (listener) => on(RESOURCE_STOP_EVENT, onKitStop(forgedCalls, listener)),
    defer: (task) => void setImmediate(task),
    warn: (warning) => printLine(warningLine(warning.kind, warning.detail)),
  }
}
