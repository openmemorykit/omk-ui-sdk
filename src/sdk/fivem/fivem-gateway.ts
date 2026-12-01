import { createOperationLimiter } from '@openmemorykit/core/shared'
import { KIT_READY_EVENT, KIT_RESOURCE, KitQuery, REPLY_EXPORT } from '../../contract'
import { SdkWarningKind, type KitGateway, type SdkWarning } from '../core'
import { createForgedCallLimiter, type ForgedCallLimiter } from './forged-call-limiter'
import { warningLine } from './warning-line'

const RESOURCE_STOP_EVENT = 'onResourceStop'
const NO_INVOKING_RESOURCE = ''

type KitExportFunction = (...args: readonly unknown[]) => unknown

function kitExport(name: string): KitExportFunction | undefined {
  const kitExports = globalThis.exports[KIT_RESOURCE] as Readonly<Record<string, KitExportFunction | undefined>>
  return kitExports[name]
}

function printLine(line: string): void {
  console.log(line)
}

function kitOnlyHandler(event: string, forgedCalls: ForgedCallLimiter, listener: (payload: unknown) => void): (payload: unknown) => undefined {
  return (payload) => {
    const caller: unknown = GetInvokingResource()
    if (caller === KIT_RESOURCE) listener(payload)
    else forgedCalls.report(event, caller)
    return undefined
  }
}

const VERSION_PROBE_FAILURE_KEY = `${SdkWarningKind.InvalidCallResult}:${KitQuery.Version}`

function isVersionProbeFailure(warning: SdkWarning): boolean {
  return warning.kind === SdkWarningKind.InvalidCallResult && warning.detail === KitQuery.Version
}

function triggeredByTheEngine(caller: unknown): boolean {
  return caller === null || caller === undefined || caller === NO_INVOKING_RESOURCE
}

function kitStopHandler(forgedCalls: ForgedCallLimiter, listener: () => void): (resourceName: unknown) => void {
  return (resourceName) => {
    if (resourceName !== KIT_RESOURCE) return
    const caller: unknown = GetInvokingResource()
    if (triggeredByTheEngine(caller)) listener()
    else forgedCalls.report(RESOURCE_STOP_EVENT, caller)
  }
}

export function createFivemGateway(): KitGateway {
  const oneLinePerMinute = createOperationLimiter({ now: () => GetGameTimer() })
  const forgedCalls = createForgedCallLimiter(oneLinePerMinute, printLine)
  return {
    call: (name, args) => {
      const target = kitExport(name)
      if (target === undefined) throw new Error(`No export ${name} in resource ${KIT_RESOURCE}`)
      return target(...args)
    },
    onReply: (listener) => globalThis.exports(REPLY_EXPORT, kitOnlyHandler(REPLY_EXPORT, forgedCalls, listener)),
    onKitReady: (listener) => on(KIT_READY_EVENT, kitOnlyHandler(KIT_READY_EVENT, forgedCalls, () => listener())),
    onKitStopped: (listener) => on(RESOURCE_STOP_EVENT, kitStopHandler(forgedCalls, listener)),
    defer: (task) => void setImmediate(task),
    warn: (warning) => {
      if (isVersionProbeFailure(warning) && !oneLinePerMinute(VERSION_PROBE_FAILURE_KEY)) return
      printLine(warningLine(warning.kind, warning.detail))
    },
  }
}
