import { warningLine } from './warning-line'

export const FORGED_CALL_KIND = 'forgedCall'
export const FORGED_CALL_INTERVAL_MS = 60_000
const NO_CALLER = '-'

export interface ForgedCallLimiter {
  report(event: string, caller: unknown): void
}

function callerName(caller: unknown): string {
  return typeof caller === 'string' && caller.length > 0 ? caller : NO_CALLER
}

export function createForgedCallLimiter(now: () => number, print: (line: string) => void): ForgedCallLimiter {
  const lastPrintedAt = new Map<string, number>()
  return {
    report: (event, caller) => {
      const current = now()
      const last = lastPrintedAt.get(event)
      if (last !== undefined && current - last < FORGED_CALL_INTERVAL_MS) return
      lastPrintedAt.set(event, current)
      print(warningLine(FORGED_CALL_KIND, `${event} from ${callerName(caller)}`))
    },
  }
}
