const WARNING_PREFIX = '[omk_ui sdk]'
const DETAIL_MAX_LENGTH = 200
const CONTROL_CHARACTERS = /[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/gu
const COLOUR_CODE = /\^(?=\d)/g
const NEUTRAL_CHARACTER = ' '
const NEUTRAL_COLOUR_CODE = '^ '

export function neutralized(text: string): string {
  const printable = text.replace(CONTROL_CHARACTERS, NEUTRAL_CHARACTER).replace(COLOUR_CODE, NEUTRAL_COLOUR_CODE)
  return Array.from(printable).slice(0, DETAIL_MAX_LENGTH).join('')
}

export function warningLine(kind: string, detail: string): string {
  return `${WARNING_PREFIX} ${kind}: ${neutralized(detail)}`
}
