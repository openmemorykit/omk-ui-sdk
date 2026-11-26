import { describe, expect, it } from 'vitest'
import {
  CallResultSchema,
  CallStatus,
  ContractErrorCode,
  ContractVersion,
  FieldValueSchema,
  FormOutcome,
  FormResultSchema,
  IdentifierSchema,
  NotificationSchema,
  NotificationTone,
  PanelSchema,
  PromptMode,
  PromptSchema,
  RadialEntrySchema,
  ReplyKind,
  ReplySchema,
  refusedCall,
  RuleKind,
} from '@openmemorykit/ui/contract'
import { countFrom, cycle, form, issueTypesOf, issuesOf, leaf, link, menu, textField } from './helpers'

const LABEL_LIMIT = 64
const IDENTIFIER_LIMIT = 64
const FIELD_LIMIT = 500
const ERRORS_LIMIT = 20
const OPTIONS_LIMIT = 50
const RULES_LIMIT = 3
const CHILDREN_LIMIT = 6
const ITEMS_LIMIT = 1000
const DURATION_MIN = 2000
const DURATION_MAX = 15000
const HOLD_MIN = 500
const HOLD_MAX = 5000
const PATH_LIMIT = 256
const DETAIL_LIMIT = 1024
const TEXT_LIMIT = 240
const VALUE_LIMIT = 48
const notification = { version: ContractVersion.V1, tone: NotificationTone.Info, title: 'Saved' }
const prompt = { version: ContractVersion.V1, id: 'open', label: 'Open', mode: PromptMode.Hold }
const error = { path: 'a', code: ContractErrorCode.Missing }

describe('literal limits', () => {
  it.each([
    ['label', (size: number) => link('a', { label: 'x'.repeat(size) }), LABEL_LIMIT],
    ['description', (size: number) => link('a', { description: 'x'.repeat(size) }), TEXT_LIMIT],
    ['link value', (size: number) => link('a', { value: 'x'.repeat(size) }), VALUE_LIMIT],
  ])('bounds the %s on both sides', (_name, build, limit) => {
    expect(issuesOf(PanelSchema, menu([build(limit)]))).toEqual([])
    expect(issuesOf(PanelSchema, menu([build(limit + 1)]))).toHaveLength(1)
  })

  it('bounds identifiers at 64 characters and by their alphabet', () => {
    expect(issuesOf(IdentifierSchema, 'a'.repeat(IDENTIFIER_LIMIT))).toEqual([])
    expect(issuesOf(IdentifierSchema, 'a'.repeat(IDENTIFIER_LIMIT + 1))).toEqual([': badIdentifier'])
    expect(issuesOf(IdentifierSchema, 'a.b_c:d-e9')).toEqual([])
    expect(issuesOf(IdentifierSchema, '9a')).toEqual([])
    expect(['', 'A', 'aB', 'a b', 'a/b', 'a+b', 'é', '_a', '.a', ':a', '-a', 'a\n'].map((value) => issuesOf(IdentifierSchema, value).length)).toEqual(Array.from({ length: 12 }, () => 1))
  })

  it('bounds the duration of a notification at 2000 and 15000', () => {
    const issuesFor = (durationMs: number): readonly string[] => issuesOf(NotificationSchema, { ...notification, durationMs })
    expect([DURATION_MIN - 1, DURATION_MIN, DURATION_MAX, DURATION_MAX + 1].map((value) => issuesFor(value).length)).toEqual([1, 0, 0, 1])
  })

  it('bounds the hold of a prompt at 500 and 5000', () => {
    const issuesFor = (holdMs: number): readonly string[] => issuesOf(PromptSchema, { ...prompt, holdMs })
    expect([HOLD_MIN - 1, HOLD_MIN, HOLD_MAX, HOLD_MAX + 1].map((value) => issuesFor(value).length)).toEqual([1, 0, 0, 1])
  })

  it('bounds a field at 500 units', () => {
    expect(issuesOf(FieldValueSchema, 'x'.repeat(FIELD_LIMIT))).toEqual([])
    expect(issuesOf(FieldValueSchema, 'x'.repeat(FIELD_LIMIT + 1))).toHaveLength(1)
    expect(issuesOf(PanelSchema, form([textField({ maxLength: FIELD_LIMIT })]))).toEqual([])
    expect(issuesOf(PanelSchema, form([textField({ maxLength: FIELD_LIMIT + 1 })]))).toHaveLength(1)
  })

  it('reports at most 20 errors', () => {
    const resultOf = (count: number): unknown => ({ status: CallStatus.Refused, errors: countFrom(count).map(() => error) })
    expect(issuesOf(CallResultSchema, resultOf(ERRORS_LIMIT))).toEqual([])
    expect(issuesOf(CallResultSchema, resultOf(ERRORS_LIMIT + 1))).toEqual(['errors: tooMany'])
  })

  it('bounds options, rules, children and items', () => {
    const optionsOf = (count: number): unknown => countFrom(count).map((index) => ({ id: `o${index}`, label: 'x' }))
    const rulesOf = (count: number): unknown => countFrom(count).map(() => ({ kind: RuleKind.Required }))
    expect(issuesOf(PanelSchema, menu([cycle({ options: optionsOf(OPTIONS_LIMIT), value: 'o0' })]))).toEqual([])
    expect(issuesOf(PanelSchema, menu([cycle({ options: optionsOf(OPTIONS_LIMIT + 1), value: 'o0' })]))).toEqual(['items.0.options: tooMany'])
    expect(issuesOf(PanelSchema, form([textField({ rules: rulesOf(RULES_LIMIT) })]))).toEqual([])
    expect(issuesOf(PanelSchema, form([textField({ rules: rulesOf(RULES_LIMIT + 1) })]))).toEqual(['items.0.rules: tooMany'])
    const children = (count: number): unknown => countFrom(count).map((index) => leaf(`c${index}`))
    expect(issuesOf(RadialEntrySchema, { version: 1, ...leaf('a'), children: children(CHILDREN_LIMIT) })).toEqual([])
    expect(issuesOf(RadialEntrySchema, { version: 1, ...leaf('a'), children: children(CHILDREN_LIMIT + 1) })).toEqual(['children: tooMany'])
    const itemsOf = (count: number): unknown => countFrom(count).map((index) => link(`l${index}`))
    expect(issuesOf(PanelSchema, menu(itemsOf(ITEMS_LIMIT)))).toEqual([])
    expect(issuesOf(PanelSchema, menu(itemsOf(ITEMS_LIMIT + 1)))).toEqual(['items: tooMany'])
  })

  it('bounds the path and the detail of a reported error', () => {
    const resultFor = (path: number, detail: number): unknown => ({ status: CallStatus.Refused, errors: [{ ...error, path: 'x'.repeat(path), detail: 'x'.repeat(detail) }] })
    expect(issuesOf(CallResultSchema, resultFor(PATH_LIMIT, DETAIL_LIMIT))).toEqual([])
    expect(issuesOf(CallResultSchema, resultFor(PATH_LIMIT + 1, 0))).toEqual(['errors.0.path: tooLong'])
    expect(issuesOf(CallResultSchema, resultFor(0, DETAIL_LIMIT + 1))).toEqual(['errors.0.detail: tooLong'])
  })
})

describe('unknown and forbidden keys', () => {
  it('refuses children under a radial child with a never issue, not a removed key', () => {
    const entry = { version: 1, ...leaf('a'), children: [leaf('b', { children: [leaf('c')] })] }
    expect(issueTypesOf(RadialEntrySchema, entry)).toEqual(['children.0.children: never'])
  })

  it('refuses reserved record names instead of dropping them', () => {
    const submitted = { kind: ReplyKind.FormSubmitted, panelId: 'add', submissionId: 1 }
    expect(issuesOf(ReplySchema, { ...submitted, values: { constructor: 'x' } })).toEqual(['values.constructor: badIdentifier'])
    expect(issuesOf(ReplySchema, { ...submitted, values: { prototype: 'x' } })).toEqual(['values.prototype: badIdentifier'])
    const ownProto: unknown = JSON.parse('{"__proto__":"x","a":"y"}')
    expect(issuesOf(ReplySchema, { ...submitted, values: ownProto })).toEqual(['values.__proto__: badIdentifier'])
    expect(issuesOf(FormResultSchema, { outcome: FormOutcome.Rejected, fieldErrors: ownProto })).toEqual(['fieldErrors.__proto__: badIdentifier'])
    expect(issuesOf(PanelSchema, menu([link('constructor')]))).toEqual(['items.0.id: badIdentifier'])
  })
})

describe('refusedCall', () => {
  it('keeps at most 20 errors so that its own schema accepts it', () => {
    const result = refusedCall(countFrom(ERRORS_LIMIT + 1).map(() => error))
    expect(issuesOf(CallResultSchema, result)).toEqual([])
    expect(result.status === CallStatus.Refused ? result.errors : []).toHaveLength(ERRORS_LIMIT)
  })
})
