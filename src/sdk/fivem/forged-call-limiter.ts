import type { OncePerMinute } from './once-per-minute'
import { warningLine } from './warning-line'

const FORGED_CALL_KIND = 'forgedCall'
const NO_CALLER = '-'

export interface ForgedCallLimiter {
  report(event: string, caller: unknown): void
}

function callerName(caller: unknown): string {
  return typeof caller === 'string' && caller.length > 0 ? caller : NO_CALLER
}

export function createForgedCallLimiter(oncePerMinute: OncePerMinute, print: (line: string) => void): ForgedCallLimiter {
  return {
    report: (event, caller) => {
      if (oncePerMinute(event)) print(warningLine(FORGED_CALL_KIND, `${event} from ${callerName(caller)}`))
    },
  }
}
