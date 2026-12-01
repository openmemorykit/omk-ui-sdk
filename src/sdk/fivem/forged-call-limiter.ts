import { warningLine } from './warning-line'

const FORGED_CALL_KIND = 'forgedCall'
const NO_CALLER = '-'

export interface ForgedCallLimiter {
  report(event: string, caller: unknown): void
}

function callerName(caller: unknown): string {
  return typeof caller === 'string' && caller.length > 0 ? caller : NO_CALLER
}

export function createForgedCallLimiter(isDue: (operation: string) => boolean, print: (line: string) => void): ForgedCallLimiter {
  return {
    report: (event, caller) => {
      if (isDue(event)) print(warningLine(FORGED_CALL_KIND, `${event} from ${callerName(caller)}`))
    },
  }
}
