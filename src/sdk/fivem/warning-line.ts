import { printable } from '@openmemorykit/core/shared'

const WARNING_PREFIX = '[omk_ui sdk]'

export function warningLine(kind: string, detail: string): string {
  return `${WARNING_PREFIX} ${kind}: ${printable(detail)}`
}
