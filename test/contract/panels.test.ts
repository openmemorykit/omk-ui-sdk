import * as v from 'valibot'
import { describe, expect, it } from 'vitest'
import {
  ActionVariant,
  BadgeTone,
  FIELD_MAX_LENGTH_MAX,
  FIELD_MAX_RULES,
  FormResultSchema,
  CYCLE_MAX_OPTIONS,
  IconName,
  ItemKind,
  LABEL_MAX_LENGTH,
  PanelSchema,
  RuleKind,
  TEXT_MAX_LENGTH,
  TextFormat,
  VALUE_MAX_LENGTH,
  FormOutcome,
} from '@openmemorykit/ui/contract'
import { countFrom, cycle, form, issuesOf, link, menu, textField } from './helpers'

const longLabel = 'x'.repeat(LABEL_MAX_LENGTH + 1)
const longText = 'x'.repeat(TEXT_MAX_LENGTH + 1)
const longValue = 'x'.repeat(VALUE_MAX_LENGTH + 1)
const BEYOND_MAX_LENGTH = FIELD_MAX_LENGTH_MAX + 1
const unsupportedVersion = 2
const SHORT_MINIMUM = 2

describe('accepted panels', () => {
  it('accepts the whitelist list panel', () => {
    const panel = menu(
      [
        { kind: ItemKind.Toggle, id: 'enabled', label: 'Enabled', value: true },
        { kind: ItemKind.Action, id: 'add', label: 'Add', icon: IconName.Plus, variant: ActionVariant.Primary },
        link('player-1', { value: '1/7', badge: { tone: BadgeTone.Neutral, label: 'Online' } }),
      ],
      { subtitle: 'Page 1' },
    )
    expect(issuesOf(PanelSchema, panel)).toEqual([])
  })

  it('accepts the whitelist add form, with the empty value the text item requires', () => {
    const panel = form([
      textField({
        id: 'identifier',
        value: '',
        maxLength: 80,
        rules: [{ kind: RuleKind.Required }, { kind: RuleKind.Format, format: TextFormat.PlayerIdentifier }],
      }),
    ])
    expect(issuesOf(PanelSchema, panel)).toEqual([])
  })

  it('accepts a minimum equal to the maximum length', () => {
    expect(issuesOf(PanelSchema, form([textField({ maxLength: 5, rules: [{ kind: RuleKind.MinLength, min: 5 }] })]))).toEqual([])
  })

  it('removes unknown keys at every level in a single pass', () => {
    const panel = menu([link('a', { extraItem: 1, other: 2, badge: { tone: BadgeTone.Info, label: 'x', extraBadge: 3 } })], { extraPanel: 1, another: 2 })
    const parsed = v.parse(PanelSchema, panel)
    expect(Object.keys(parsed).sort()).toEqual(['id', 'items', 'kind', 'title', 'version'])
    expect(parsed.items[0]).toEqual({ kind: ItemKind.Link, id: 'a', label: 'Link a', badge: { tone: BadgeTone.Info, label: 'x' } })
  })

  it('requires the value of a text item', () => {
    const withoutValue = { kind: ItemKind.Text, id: 'name', label: 'Name', maxLength: 20 }
    expect(issuesOf(PanelSchema, form([withoutValue]))).toEqual(['items.0.value: wrongType'])
  })

  it.each([
    ['action', { kind: ItemKind.Action, id: 'drop', label: 'Drop', confirm: { title: 'Sure', text: 'Really', confirmLabel: 'Yes', cancelLabel: 'No', danger: true }, busy: false }],
    ['link', link('next', { value: '2/7', description: 'More', disabled: { reason: 'Locked' } })],
    ['info', { kind: ItemKind.Info, id: 'count', label: 'Players', value: '42', badge: { tone: BadgeTone.Success, label: 'Ok' } }],
    ['cycle', cycle()],
    ['toggle', { kind: ItemKind.Toggle, id: 'flag', label: 'Flag', value: false }],
    ['text', textField({ placeholder: 'Type', rules: [{ kind: RuleKind.MinLength, min: SHORT_MINIMUM, message: 'Short' }] })],
    ['section', { kind: ItemKind.Section, id: 'group', label: 'Group' }],
  ])('accepts a panel holding a %s item', (_kind, item) => {
    expect(issuesOf(PanelSchema, menu([item]))).toEqual([])
    expect(issuesOf(PanelSchema, form([item]))).toEqual([])
  })

  it('converts Lua tables for items, options and rules', () => {
    const luaPanel = menu({ '1': cycle({ options: { '1': { id: 'low', label: 'Low' } } }), '2': textField({ rules: {} }) })
    const parsed = v.parse(PanelSchema, luaPanel)
    expect(Array.isArray(parsed.items)).toBe(true)
    expect(parsed.items).toHaveLength(SHORT_MINIMUM)
  })

  it('accepts an empty panel written as an empty table', () => {
    expect(v.parse(PanelSchema, menu({})).items).toEqual([])
  })
})

describe('refused panels', () => {
  it.each([
    ['title', menu([], { title: longLabel }), ['title: tooLong']],
    ['subtitle', menu([], { subtitle: longLabel }), ['subtitle: tooLong']],
    ['emptyText', menu([], { emptyText: longText }), ['emptyText: tooLong']],
    ['submitLabel', form([], { submitLabel: longLabel }), ['submitLabel: tooLong']],
    ['version', menu([], { version: unsupportedVersion }), ['version: unsupportedVersion']],
    ['explicit undefined version', { ...menu([]), version: undefined }, ['version: unsupportedVersion']],
    ['kind', menu([], { kind: 'foo' }), ['kind: unknownValue']],
    ['uppercase identifier', menu([], { id: 'Abc' }), ['id: badIdentifier']],
    ['leading dash identifier', menu([], { id: '-x' }), ['id: badIdentifier']],
    ['items not a list', menu('text'), ['items: wrongType']],
    ['not an object', 'panel', [': wrongType']],
    ['item not an object', menu([1]), ['items.0: wrongType']],
    ['item null', menu([null]), ['items.0: wrongType']],
  ])('refuses %s', (_label, panel, expected) => {
    expect(issuesOf(PanelSchema, panel)).toEqual(expected)
  })

  it.each([
    ['label', link('a', { label: longLabel }), ['items.0.label: tooLong']],
    ['description', link('a', { description: longText }), ['items.0.description: tooLong']],
    ['disabled reason', link('a', { disabled: { reason: longText } }), ['items.0.disabled.reason: tooLong']],
    ['link value', link('a', { value: longValue }), ['items.0.value: tooLong']],
    ['badge label', link('a', { badge: { tone: BadgeTone.Info, label: longLabel } }), ['items.0.badge.label: tooLong']],
    ['badge tone', link('a', { badge: { tone: 'loud', label: 'x' } }), ['items.0.badge.tone: unknownValue']],
    ['unknown icon', link('a', { icon: 'rocket' }), ['items.0.icon: unknownValue']],
    ['explicit undefined', link('a', { description: undefined }), ['items.0.description: wrongType']],
    ['info value', { kind: ItemKind.Info, id: 'a', label: 'a', value: longValue }, ['items.0.value: tooLong']],
    ['info without value', { kind: ItemKind.Info, id: 'a', label: 'a' }, ['items.0.value: wrongType']],
    ['item identifier', link('Abc'), ['items.0.id: badIdentifier']],
    ['unknown kind', { kind: 'foo', id: 'a', label: 'a' }, ['items.0.kind: unknownValue']],
    ['confirm title', { kind: ItemKind.Action, id: 'a', label: 'a', confirm: { title: longLabel, text: 't', confirmLabel: 'c' } }, ['items.0.confirm.title: tooLong']],
    ['confirm text', { kind: ItemKind.Action, id: 'a', label: 'a', confirm: { title: 't', text: longText, confirmLabel: 'c' } }, ['items.0.confirm.text: tooLong']],
    ['confirm label', { kind: ItemKind.Action, id: 'a', label: 'a', confirm: { title: 't', text: 't', confirmLabel: longLabel } }, ['items.0.confirm.confirmLabel: tooLong']],
    ['cancel label', { kind: ItemKind.Action, id: 'a', label: 'a', confirm: { title: 't', text: 't', confirmLabel: 'c', cancelLabel: longLabel } }, ['items.0.confirm.cancelLabel: tooLong']],
    ['action variant', { kind: ItemKind.Action, id: 'a', label: 'a', variant: 'huge' }, ['items.0.variant: unknownValue']],
  ])('refuses an item with a bad %s', (_label, item, expected) => {
    expect(issuesOf(PanelSchema, menu([item]))).toEqual(expected)
  })

  it('points at the second occurrence of a duplicated item identifier', () => {
    expect(issuesOf(PanelSchema, menu([link('a'), link('b'), link('a')]))).toEqual(['items.2: duplicateId'])
  })

  it('refuses a sparse list of items', () => {
    expect(issuesOf(PanelSchema, menu({ '1': link('a'), '3': link('b') }))).toEqual(['items: sparseList'])
  })
})

describe('refused fields', () => {
  const options = (count: number): unknown => countFrom(count).map((index) => ({ id: `option-${index}`, label: 'x' }))
  const tooManyRules = countFrom(FIELD_MAX_RULES + 1).map(() => ({ kind: RuleKind.Required }))

  it.each([
    ['51 options', cycle({ options: options(CYCLE_MAX_OPTIONS + 1) }), ['items.0.options: tooMany']],
    ['no option', cycle({ options: [] }), ['items.0.options: missing']],
    ['no option as an empty table', cycle({ options: {} }), ['items.0.options: missing']],
    ['value out of the options', cycle({ value: 'medium' }), ['items.0.value: unknownValue']],
    ['option label', cycle({ options: [{ id: 'low', label: longLabel }] }), ['items.0.options.0.label: tooLong']],
    ['option identifier', cycle({ options: [{ id: 'Low', label: 'x' }] }), ['items.0.options.0.id: badIdentifier']],
    ['duplicated option', cycle({ options: [{ id: 'low', label: 'x' }, { id: 'low', label: 'y' }] }), ['items.0.options.1: duplicateId']],
    ['maxLength 0', textField({ maxLength: 0 }), ['items.0.maxLength: outOfRange']],
    ['maxLength 501', textField({ maxLength: BEYOND_MAX_LENGTH }), ['items.0.maxLength: outOfRange']],
    ['maxLength 0 with a value', textField({ maxLength: 0, value: 'a' }), ['items.0.maxLength: outOfRange']],
    ['invalid maxLength with a minimum', textField({ maxLength: -3, rules: [{ kind: RuleKind.MinLength, min: 1 }] }), ['items.0.maxLength: outOfRange']],
    ['fractional maxLength', textField({ maxLength: 1.5 }), ['items.0.maxLength: wrongType']],
    ['infinite maxLength', textField({ maxLength: Infinity }), ['items.0.maxLength: wrongType', 'items.0.maxLength: outOfRange']],
    ['value beyond maxLength', textField({ maxLength: 3, value: 'abcd' }), ['items.0.value: tooLong']],
    ['value beyond 500', textField({ value: 'x'.repeat(BEYOND_MAX_LENGTH) }), ['items.0.value: tooLong']],
    ['placeholder', textField({ placeholder: longLabel }), ['items.0.placeholder: tooLong']],
    ['4 rules', textField({ rules: tooManyRules }), ['items.0.rules: tooMany']],
    ['rule min 0', textField({ rules: [{ kind: RuleKind.MinLength, min: 0 }] }), ['items.0.rules.0.min: outOfRange']],
    ['rule min 501', textField({ rules: [{ kind: RuleKind.MinLength, min: BEYOND_MAX_LENGTH }] }), ['items.0.rules.0.min: outOfRange']],
    ['rule min above maxLength', textField({ maxLength: 5, rules: [{ kind: RuleKind.MinLength, min: 6 }] }), ['items.0.rules.0.min: outOfRange']],
    ['rule message', textField({ rules: [{ kind: RuleKind.Required, message: longText }] }), ['items.0.rules.0.message: tooLong']],
    ['rule kind', textField({ rules: [{ kind: 'foo' }] }), ['items.0.rules.0.kind: unknownValue']],
    ['rule format', textField({ rules: [{ kind: RuleKind.Format, format: 'emoji' }] }), ['items.0.rules.0.format: unknownValue']],
    ['toggle value', { kind: ItemKind.Toggle, id: 'a', label: 'a', value: 'yes' }, ['items.0.value: wrongType']],
  ])('refuses %s', (_label, item, expected) => {
    expect(issuesOf(PanelSchema, form([item]))).toEqual(expected)
  })
})

describe('FormResultSchema', () => {
  it.each([
    [{ outcome: FormOutcome.Accepted }],
    [{ outcome: FormOutcome.Accepted, keepOpen: true }],
    [{ outcome: FormOutcome.Rejected }],
    [{ outcome: FormOutcome.Rejected, message: 'No', fieldErrors: { name: 'Taken' } }],
    [{ outcome: FormOutcome.Rejected, fieldErrors: [] }],
  ])('accepts %j', (result) => {
    expect(issuesOf(FormResultSchema, result)).toEqual([])
  })

  it('turns an empty field error list into an empty record', () => {
    expect(v.parse(FormResultSchema, { outcome: FormOutcome.Rejected, fieldErrors: [] })).toEqual({ outcome: FormOutcome.Rejected, fieldErrors: {} })
  })

  it.each([
    ['unknown outcome', { outcome: 'maybe' }, ['outcome: unknownValue']],
    ['message', { outcome: FormOutcome.Rejected, message: longText }, ['message: tooLong']],
    ['field error', { outcome: FormOutcome.Rejected, fieldErrors: { name: longText } }, ['fieldErrors.name: tooLong']],
    ['field error key', { outcome: FormOutcome.Rejected, fieldErrors: { Name: 'x' } }, ['fieldErrors.Name: badIdentifier']],
  ])('refuses %s', (_label, result, expected) => {
    expect(issuesOf(FormResultSchema, result)).toEqual(expected)
  })
})
