import * as v from 'valibot'
import { describe, expect, it } from 'vitest'
import {
  CALL_DONE,
  CallResultSchema,
  CallStatus,
  CloseReason,
  ConfirmRequestSchema,
  ContractErrorCode,
  ContractVersion,
  FieldValueSchema,
  FIELD_MAX_LENGTH_MAX,
  LABEL_MAX_LENGTH,
  MAX_REPORTED_ERRORS,
  NotificationSchema,
  NotificationTone,
  NOTIFICATION_DURATION_MAX_MS,
  NOTIFICATION_DURATION_MIN_MS,
  PromptMode,
  PromptSchema,
  PROMPT_HOLD_MAX_MS,
  PROMPT_HOLD_MIN_MS,
  RADIAL_MAX_CHILDREN,
  RadialEntrySchema,
  RadialLeafSchema,
  ReplyKind,
  ReplySchema,
  TEXT_MAX_LENGTH,
  refusedCall,
} from '@openmemorykit/ui/contract'
import { countFrom, issuesOf, leaf } from './helpers'

const longLabel = 'x'.repeat(LABEL_MAX_LENGTH + 1)
const longText = 'x'.repeat(TEXT_MAX_LENGTH + 1)
const unsupportedVersion = 2
const notification = { version: ContractVersion.V1, tone: NotificationTone.Info, title: 'Saved' }
const prompt = { version: ContractVersion.V1, id: 'open-door', label: 'Open', mode: PromptMode.Hold }
const confirmation = { version: ContractVersion.V1, id: 'remove-1', title: 'Remove', text: 'Sure?', confirmLabel: 'Yes' }
const radialEntry = { version: ContractVersion.V1, ...leaf('actions') }

describe('NotificationSchema', () => {
  it('accepts a full notification', () => {
    expect(issuesOf(NotificationSchema, { ...notification, text: 'Done', durationMs: NOTIFICATION_DURATION_MIN_MS, key: 'save:1' })).toEqual([])
    expect(issuesOf(NotificationSchema, { ...notification, durationMs: NOTIFICATION_DURATION_MAX_MS })).toEqual([])
  })

  it.each([
    ['duration 1999', { durationMs: NOTIFICATION_DURATION_MIN_MS - 1 }, ['durationMs: outOfRange']],
    ['duration 15001', { durationMs: NOTIFICATION_DURATION_MAX_MS + 1 }, ['durationMs: outOfRange']],
    ['fractional duration', { durationMs: 2500.5 }, ['durationMs: wrongType']],
    ['title', { title: longLabel }, ['title: tooLong']],
    ['text', { text: longText }, ['text: tooLong']],
    ['key', { key: 'Abc' }, ['key: badIdentifier']],
    ['tone', { tone: 'loud' }, ['tone: unknownValue']],
    ['version', { version: unsupportedVersion }, ['version: unsupportedVersion']],
  ])('refuses %s', (_label, overrides, expected) => {
    expect(issuesOf(NotificationSchema, { ...notification, ...overrides })).toEqual(expected)
  })
})

describe('PromptSchema', () => {
  it('accepts press and hold prompts', () => {
    expect(issuesOf(PromptSchema, { ...prompt, holdMs: PROMPT_HOLD_MIN_MS })).toEqual([])
    expect(issuesOf(PromptSchema, { ...prompt, mode: PromptMode.Press })).toEqual([])
  })

  it.each([
    ['hold 499', { holdMs: PROMPT_HOLD_MIN_MS - 1 }, ['holdMs: outOfRange']],
    ['hold 5001', { holdMs: PROMPT_HOLD_MAX_MS + 1 }, ['holdMs: outOfRange']],
    ['label', { label: longLabel }, ['label: tooLong']],
    ['mode', { mode: 'tap' }, ['mode: unknownValue']],
    ['identifier', { id: '-x' }, ['id: badIdentifier']],
  ])('refuses %s', (_label, overrides, expected) => {
    expect(issuesOf(PromptSchema, { ...prompt, ...overrides })).toEqual(expected)
  })
})

describe('ConfirmRequestSchema', () => {
  it('accepts a confirmation', () => {
    expect(issuesOf(ConfirmRequestSchema, { ...confirmation, danger: true, cancelLabel: 'No' })).toEqual([])
  })

  it.each([
    ['text', { text: longText }, ['text: tooLong']],
    ['identifier', { id: 'Remove' }, ['id: badIdentifier']],
    ['explicit undefined label', { confirmLabel: undefined }, ['confirmLabel: wrongType']],
  ])('refuses %s', (_label, overrides, expected) => {
    expect(issuesOf(ConfirmRequestSchema, { ...confirmation, ...overrides })).toEqual(expected)
  })
})

describe('radial schemas', () => {
  const children = (count: number): unknown => countFrom(count).map((index) => leaf(`child-${index}`))

  it('accepts an entry with up to 6 children', () => {
    expect(issuesOf(RadialEntrySchema, { ...radialEntry, children: children(RADIAL_MAX_CHILDREN) })).toEqual([])
    expect(issuesOf(RadialEntrySchema, radialEntry)).toEqual([])
  })

  it('accepts children written as a Lua table', () => {
    expect(v.parse(RadialEntrySchema, { ...radialEntry, children: { '1': leaf('first') } }).children).toHaveLength(1)
  })

  it.each([
    ['7 children', { ...radialEntry, children: children(RADIAL_MAX_CHILDREN + 1) }, ['children: tooMany']],
    ['a third level', { ...radialEntry, children: [leaf('child', { children: [leaf('deep')] })] }, ['children.0.children: wrongType']],
    ['an empty third level', { ...radialEntry, children: [leaf('child', { children: [] })] }, ['children.0.children: wrongType']],
    ['duplicated children', { ...radialEntry, children: [leaf('same'), leaf('same')] }, ['children.1: duplicateId']],
    ['label', { ...radialEntry, label: longLabel }, ['label: tooLong']],
    ['unknown icon', { ...radialEntry, icon: 'rocket' }, ['icon: unknownValue']],
    ['explicit undefined description', { ...radialEntry, description: undefined }, ['description: wrongType']],
    ['description', { ...radialEntry, description: longText }, ['description: tooLong']],
    ['version', { ...radialEntry, version: unsupportedVersion }, ['version: unsupportedVersion']],
  ])('refuses %s', (_label, entry, expected) => {
    expect(issuesOf(RadialEntrySchema, entry)).toEqual(expected)
  })

  it('refuses children on a leaf', () => {
    expect(issuesOf(RadialLeafSchema, leaf('child', { children: [] }))).toEqual(['children: wrongType'])
    expect(issuesOf(RadialLeafSchema, leaf('child'))).toEqual([])
  })
})

describe('call results', () => {
  it('accepts done and refused results', () => {
    expect(v.parse(CallResultSchema, CALL_DONE)).toEqual({ status: CallStatus.Done })
    const refused = refusedCall([{ path: 'items.0', code: ContractErrorCode.TooLong, detail: 'x' }])
    expect(v.parse(CallResultSchema, refused)).toEqual(refused)
  })

  it('accepts refused errors written as a Lua table', () => {
    const parsed = v.parse(CallResultSchema, { status: CallStatus.Refused, errors: { '1': { path: 'id', code: ContractErrorCode.BadIdentifier } } })
    expect(parsed).toEqual({ status: CallStatus.Refused, errors: [{ path: 'id', code: ContractErrorCode.BadIdentifier }] })
  })

  it.each([
    ['unknown status', { status: 'maybe' }, ['status: unknownValue']],
    ['unknown code', { status: CallStatus.Refused, errors: [{ path: 'a', code: 'nope' }] }, ['errors.0.code: unknownValue']],
    ['21 errors', { status: CallStatus.Refused, errors: countFrom(MAX_REPORTED_ERRORS + 1).map(() => ({ path: 'a', code: ContractErrorCode.Missing })) }, ['errors: tooMany']],
  ])('refuses %s', (_label, result, expected) => {
    expect(issuesOf(CallResultSchema, result)).toEqual(expected)
  })
})

describe('replies', () => {
  it.each([
    [{ kind: ReplyKind.ItemSelected, panelId: 'main', itemId: 'add' }],
    [{ kind: ReplyKind.ValueChanged, panelId: 'main', itemId: 'flag', value: true }],
    [{ kind: ReplyKind.ValueChanged, panelId: 'main', itemId: 'name', value: 'text' }],
    [{ kind: ReplyKind.FormSubmitted, panelId: 'add', submissionId: 3, values: { name: 'x', flag: false } }],
    [{ kind: ReplyKind.ConfirmAnswered, confirmId: 'remove-1', confirmed: true }],
    [{ kind: ReplyKind.PanelClosed, panelId: 'main', reason: CloseReason.KitStopped }],
    [{ kind: ReplyKind.RadialSelected, entryId: 'actions' }],
    [{ kind: ReplyKind.RadialSelected, entryId: 'actions', childId: 'first' }],
    [{ kind: ReplyKind.PromptCompleted, promptId: 'open-door' }],
  ])('accepts %j', (reply) => {
    expect(issuesOf(ReplySchema, reply)).toEqual([])
  })

  it('keeps numeric field names of a submitted form as record keys, and an empty form as an empty record', () => {
    const submitted = { kind: ReplyKind.FormSubmitted, panelId: 'add', submissionId: 1 }
    expect(v.parse(ReplySchema, { ...submitted, values: { '1': 'x', '2': true } })).toMatchObject({ values: { '1': 'x', '2': true } })
    expect(v.parse(ReplySchema, { ...submitted, values: [] })).toMatchObject({ values: {} })
  })

  it.each([
    ['unknown kind', { kind: 'foo' }, ['kind: unknownValue']],
    ['unknown reason', { kind: ReplyKind.PanelClosed, panelId: 'main', reason: 'because' }, ['reason: unknownValue']],
    ['numeric value', { kind: ReplyKind.ValueChanged, panelId: 'main', itemId: 'a', value: 3 }, ['value: wrongType']],
    ['long value', { kind: ReplyKind.ValueChanged, panelId: 'main', itemId: 'a', value: 'x'.repeat(FIELD_MAX_LENGTH_MAX + 1) }, ['value: tooLong']],
    ['fractional submission', { kind: ReplyKind.FormSubmitted, panelId: 'add', submissionId: 1.5, values: {} }, ['submissionId: wrongType']],
    ['values as a list', { kind: ReplyKind.FormSubmitted, panelId: 'add', submissionId: 1, values: ['x'] }, ['values: wrongType']],
    ['null child', { kind: ReplyKind.RadialSelected, entryId: 'a', childId: null }, ['childId: wrongType']],
    ['negative submission', { kind: ReplyKind.FormSubmitted, panelId: 'add', submissionId: -1, values: {} }, ['submissionId: outOfRange']],
    ['bad panel identifier', { kind: ReplyKind.ItemSelected, panelId: 'Main', itemId: 'a' }, ['panelId: badIdentifier']],
    ['explicit undefined child', { kind: ReplyKind.RadialSelected, entryId: 'a', childId: undefined }, ['childId: wrongType']],
  ])('refuses %s', (_label, reply, expected) => {
    expect(issuesOf(ReplySchema, reply)).toEqual(expected)
  })

  it('accepts a field value of 500 units and refuses 501', () => {
    expect(issuesOf(FieldValueSchema, 'x'.repeat(FIELD_MAX_LENGTH_MAX))).toEqual([])
    expect(issuesOf(FieldValueSchema, 'x'.repeat(FIELD_MAX_LENGTH_MAX + 1))).toEqual([': tooLong'])
    expect(issuesOf(FieldValueSchema, false)).toEqual([])
    expect(issuesOf(FieldValueSchema, null)).toEqual([': wrongType'])
  })
})
