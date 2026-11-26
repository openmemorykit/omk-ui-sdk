import * as v from 'valibot'
import { describe, expect, it } from 'vitest'
import {
  CALL_MAX_BYTES,
  ContractVersion,
  ERROR_PATH_MAX_LENGTH,
  FormOutcome,
  FormResultSchema,
  IconName,
  ItemKind,
  LABEL_MAX_LENGTH,
  MAX_REPORTED_ERRORS,
  NotificationSchema,
  NotificationTone,
  PANEL_MAX_ITEMS,
  PanelSchema,
  RadialEntrySchema,
  ReplyKind,
  ReplySchema,
} from '@openmemorykit/ui/contract'
import { validateContract, ValidationStatus } from '@openmemorykit/ui/validation'
import { countFrom, cycle, form, leaf, link, menu, textField } from '../contract/helpers'
import { acceptedValue, hasOwnKey, refusalOf, unknownFieldsOf, withoutKey } from './helpers'

const UNKNOWN_FIELD_ITEMS = 500
const EXTRA_UNKNOWN_FIELDS = 5
const LONG_KEY_FACTOR = 2
const INHERITED_NAMES = ['toString', 'constructor', 'hasOwnProperty', '__proto__'] as const
const notification = { version: ContractVersion.V1, tone: NotificationTone.Info, title: 'Saved' }
const radialEntry = { version: ContractVersion.V1, ...leaf('actions') }
const SizedSchema = v.object({ text: v.string() })
const EMPTY_SIZED_BYTES = JSON.stringify({ text: '' }).length
const TWO_BYTE_CHARACTER_BYTES = 2
const UNITS_PER_EMOJI = 2

function sized(totalBytes: number, wideCount: number): unknown {
  const asciiCount = totalBytes - EMPTY_SIZED_BYTES - wideCount * TWO_BYTE_CHARACTER_BYTES
  return { text: 'é'.repeat(wideCount) + 'a'.repeat(asciiCount) }
}

describe('validateContract: each contract code with its path', () => {
  it.each([
    ['WrongType', menu([link('a', { label: 3 })]), ['items.0.label: wrongType']],
    ['Missing (absent key)', menu([withoutKey(link('a'), 'label')]), ['items.0.label: missing']],
    ['Missing (no option)', form([cycle({ options: [] })]), ['items.0.options: missing']],
    ['UnsupportedVersion', menu([], { version: 2 }), ['version: unsupportedVersion (1)']],
    ['TooLong', menu([link('a', { label: 'x'.repeat(LABEL_MAX_LENGTH + 1) })]), ['items.0.label: tooLong']],
    ['TooMany', menu(countFrom(PANEL_MAX_ITEMS + 1).map((index) => link(`l${index}`))), ['items: tooMany']],
    ['OutOfRange', form([textField({ maxLength: 0 })]), ['items.0.maxLength: outOfRange']],
    ['UnknownValue', menu([link('a', { icon: 'rocket' })]), ['items.0.icon: unknownValue']],
    ['BadIdentifier', menu([link('A')]), ['items.0.id: badIdentifier']],
    ['DuplicateId', menu([link('a'), link('a')]), ['items.1: duplicateId']],
    ['SparseList', menu({ 1: link('a'), 3: link('b') }), ['items: sparseList']],
    ['FunctionNotAllowed', menu([link('a', { onSelect: () => undefined })]), ['items.0.onSelect: functionNotAllowed']],
  ])('%s', (_name, payload, expected) => {
    expect(refusalOf(validateContract(PanelSchema, payload))).toEqual(expected)
  })

  it('gives Missing for an absent version and WrongType for a label of 3', () => {
    expect(refusalOf(validateContract(PanelSchema, withoutKey(menu([]), 'version')))).toEqual(['version: missing'])
    expect(refusalOf(validateContract(PanelSchema, menu([link('a', { label: 3 })])))).toEqual(['items.0.label: wrongType'])
  })

  it('refuses a third radial level instead of removing it', () => {
    const result = validateContract(RadialEntrySchema, { ...radialEntry, children: [leaf('child', { children: [leaf('deep')] })] })
    expect(refusalOf(result)).toEqual(['children.0.children: wrongType'])
  })
})

describe('validateContract: absent values and unknown fields', () => {
  it('accepts a valid panel and reports no unknown field', () => {
    const payload = menu([link('a'), link('b', { value: '3' })], { subtitle: 'Sub' })
    const result = validateContract(PanelSchema, payload)
    expect(result.status).toBe(ValidationStatus.Accepted)
    expect(acceptedValue(result)).toEqual(payload)
    expect(unknownFieldsOf(result)).toEqual([])
  })

  it('treats null as absent', () => {
    const result = validateContract(PanelSchema, menu([link('a', { icon: null })], { subtitle: null }))
    expect(unknownFieldsOf(result)).toEqual([])
    const value = acceptedValue(result)
    expect(hasOwnKey(value, 'subtitle')).toBe(false)
    expect(hasOwnKey(value.items[0], 'icon')).toBe(false)
    expect(refusalOf(validateContract(PanelSchema, menu([], { version: null })))).toEqual(['version: missing'])
  })

  it('accepts an unknown field, reports it and removes it from the output', () => {
    const result = validateContract(PanelSchema, menu([link('a', { foo: { bar: 1 } })], { theme: 'dark' }))
    expect(unknownFieldsOf(result)).toEqual(['theme', 'items.*.foo'])
    const value = acceptedValue(result)
    expect(hasOwnKey(value, 'theme')).toBe(false)
    expect(hasOwnKey(value.items[0], 'foo')).toBe(false)
  })

  it('reports an unknown field of 500 items as a single path', () => {
    const items = countFrom(UNKNOWN_FIELD_ITEMS).map((index) => link(`l${index}`, { foo: index }))
    expect(unknownFieldsOf(validateContract(PanelSchema, menu(items)))).toEqual(['items.*.foo'])
  })

  it('reports at most 20 unknown fields, each cut to the length of an error path', () => {
    const extras = Object.fromEntries(countFrom(MAX_REPORTED_ERRORS + EXTRA_UNKNOWN_FIELDS).map((index) => [`extra${index}`, index]))
    expect(unknownFieldsOf(validateContract(PanelSchema, menu([], extras)))).toHaveLength(MAX_REPORTED_ERRORS)
    const longKey = 'k'.repeat(ERROR_PATH_MAX_LENGTH * LONG_KEY_FACTOR)
    expect(unknownFieldsOf(validateContract(PanelSchema, menu([], { [longKey]: 1 })))).toEqual([longKey.slice(0, ERROR_PATH_MAX_LENGTH)])
  })

  it('compares the items of a Lua table list by position', () => {
    const result = validateContract(PanelSchema, menu({ 2: link('b', { foo: 1 }), 1: link('a') }))
    expect(unknownFieldsOf(result)).toEqual(['items.*.foo'])
    expect(acceptedValue(result).items.map((item) => item.id)).toEqual(['a', 'b'])
  })

  it.each(INHERITED_NAMES)('reports an own key named %s as unknown and leaves it out', (name) => {
    const payload: unknown = JSON.parse(`{"version":1,"tone":"info","title":"Saved","${name}":"x"}`)
    const result = validateContract(NotificationSchema, payload)
    expect(unknownFieldsOf(result)).toEqual([name])
    expect(hasOwnKey(acceptedValue(result), name)).toBe(false)
  })

  it('keeps every key of a record and reports none of them', () => {
    const reply = { kind: ReplyKind.FormSubmitted, panelId: 'add', submissionId: 0, values: { name: 'x', hasownproperty: true, tostring: 'y' } }
    const result = validateContract(ReplySchema, reply)
    expect(unknownFieldsOf(result)).toEqual([])
    expect(acceptedValue(result)).toEqual(reply)
  })

  it('refuses a reserved name in a record as a bad identifier', () => {
    const reply: unknown = JSON.parse('{"kind":"formSubmitted","panelId":"add","submissionId":0,"values":{"__proto__":"x","name":"y"}}')
    expect(refusalOf(validateContract(ReplySchema, reply))).toEqual(['values.__proto__: badIdentifier'])
    const rejected = { outcome: FormOutcome.Rejected, fieldErrors: { constructor: 'x' } }
    expect(refusalOf(validateContract(FormResultSchema, rejected))).toEqual(['fieldErrors.constructor: badIdentifier'])
  })

  it('refuses a function at the root, in a list and under an unknown key', () => {
    expect(refusalOf(validateContract(PanelSchema, () => undefined))).toEqual([': functionNotAllowed'])
    expect(refusalOf(validateContract(PanelSchema, menu([link('a'), () => undefined])))).toEqual(['items.1: functionNotAllowed'])
    expect(refusalOf(validateContract(PanelSchema, menu([], { extra: { handler: () => undefined } })))).toEqual(['extra.handler: functionNotAllowed'])
  })

  it('refuses a strict unknown key in a schema that asks for it, with the real indices', () => {
    const StrictSchema = v.strictObject({ id: v.string() })
    expect(refusalOf(validateContract(StrictSchema, { id: 'a', foo: 1 }))).toEqual(['foo: wrongType'])
    const StrictListSchema = v.array(StrictSchema)
    expect(refusalOf(validateContract(StrictListSchema, [{ id: 'a', foo: 1 }, { id: 'b', foo: 2 }]))).toEqual(['0.foo: wrongType', '1.foo: wrongType'])
  })

  it('gives Missing to an undefined item and WrongType to a null item', () => {
    expect(refusalOf(validateContract(PanelSchema, menu([undefined])))).toEqual(['items.0: missing'])
    expect(refusalOf(validateContract(PanelSchema, menu([null])))).toEqual(['items.0: wrongType'])
  })

  it('refuses a container that is neither a plain object nor an array', () => {
    expect(refusalOf(validateContract(PanelSchema, menu(new Map([[1, link('a')]]))))).toEqual(['items: wrongType'])
  })
})

describe('validateContract: lengths, sizes and counts', () => {
  it('counts lengths in UTF-16 units', () => {
    const emoji = '\u{1F600}'
    expect(validateContract(NotificationSchema, { ...notification, title: 'é'.repeat(LABEL_MAX_LENGTH) }).status).toBe(ValidationStatus.Accepted)
    expect(refusalOf(validateContract(NotificationSchema, { ...notification, title: 'é'.repeat(LABEL_MAX_LENGTH + 1) }))).toEqual(['title: tooLong'])
    expect(validateContract(NotificationSchema, { ...notification, title: emoji.repeat(LABEL_MAX_LENGTH / UNITS_PER_EMOJI) }).status).toBe(ValidationStatus.Accepted)
    expect(refusalOf(validateContract(NotificationSchema, { ...notification, title: emoji.repeat(LABEL_MAX_LENGTH / UNITS_PER_EMOJI + 1) }))).toEqual(['title: tooLong'])
  })

  it('accepts 262 144 bytes of JSON and refuses 262 145', () => {
    expect(validateContract(SizedSchema, sized(CALL_MAX_BYTES, 0)).status).toBe(ValidationStatus.Accepted)
    expect(refusalOf(validateContract(SizedSchema, sized(CALL_MAX_BYTES + 1, 0)))).toEqual([': tooLarge (bytes)'])
  })

  it('counts sizes in UTF-8 bytes', () => {
    const wideCount = Math.floor((CALL_MAX_BYTES - EMPTY_SIZED_BYTES) / TWO_BYTE_CHARACTER_BYTES)
    const oversized = sized(CALL_MAX_BYTES + 1, wideCount)
    expect(JSON.stringify(oversized).length).toBeLessThan(CALL_MAX_BYTES / TWO_BYTE_CHARACTER_BYTES + EMPTY_SIZED_BYTES)
    expect(validateContract(SizedSchema, sized(CALL_MAX_BYTES, wideCount)).status).toBe(ValidationStatus.Accepted)
    expect(refusalOf(validateContract(SizedSchema, oversized))).toEqual([': tooLarge (bytes)'])
  })

  it('accepts 1 000 items and refuses 1 001', () => {
    expect(validateContract(PanelSchema, menu(countFrom(PANEL_MAX_ITEMS).map((index) => link(`l${index}`)))).status).toBe(ValidationStatus.Accepted)
    expect(refusalOf(validateContract(PanelSchema, menu(countFrom(PANEL_MAX_ITEMS + 1).map((index) => link(`l${index}`)))))).toEqual(['items: tooMany'])
  })

  it('refuses a BigInt as not serializable, with an empty path', () => {
    expect(refusalOf(validateContract(PanelSchema, menu([], { extra: BigInt(1) })))).toEqual([': wrongType (notSerializable)'])
  })

  it('refuses a typed view before measuring it', () => {
    expect(refusalOf(validateContract(PanelSchema, menu([], { extra: new Uint8Array(1) })))).toEqual(['extra: wrongType'])
  })

  it('never throws on an input that throws while it is read', () => {
    const throwing = Object.defineProperty({}, 'label', { enumerable: true, get: () => { throw new Error('read') } })
    expect(refusalOf(validateContract(PanelSchema, menu([throwing])))).toEqual([': wrongType (notSerializable)'])
  })

  it('gives an icon and a kind from the contract vocabularies to the accepted output', () => {
    const value = acceptedValue(validateContract(PanelSchema, menu([link('a', { icon: IconName.User })])))
    expect(value.items[0]?.kind).toBe(ItemKind.Link)
  })
})
