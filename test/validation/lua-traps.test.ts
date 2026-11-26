import { describe, expect, it } from 'vitest'
import { createSerializationFake, EmptyTableShape, luaTable } from '@openmemorykit/core/testing'
import { CloseReason, FormOutcome, FormResultSchema, PanelSchema, ReplyKind, ReplySchema } from '@openmemorykit/ui/contract'
import { validateContract, ValidationStatus } from '@openmemorykit/ui/validation'
import { form, link, menu, textField } from '../contract/helpers'
import { acceptedValue, hasOwnKey, refusalOf, unknownFieldsOf } from './helpers'

const FRACTIONAL_MAX_LENGTH = 10.5
const FIRST_INDEX = 1
const HOLE_AFTER_INDEX = 3
const EMPTY_TABLE_SHAPES = [EmptyTableShape.List, EmptyTableShape.Object] as const

const replies = [
  { kind: ReplyKind.ItemSelected, panelId: 'main', itemId: 'a' },
  { kind: ReplyKind.ValueChanged, panelId: 'main', itemId: 'name', value: 'Ada' },
  { kind: ReplyKind.ValueChanged, panelId: 'main', itemId: 'lights', value: true },
  { kind: ReplyKind.FormSubmitted, panelId: 'add', submissionId: 3, values: { name: 'Ada', lights: false } },
  { kind: ReplyKind.ConfirmAnswered, confirmId: 'delete', confirmed: true },
  { kind: ReplyKind.PanelClosed, panelId: 'main', reason: CloseReason.Back },
  { kind: ReplyKind.RadialSelected, entryId: 'actions' },
  { kind: ReplyKind.RadialSelected, entryId: 'actions', childId: 'wave' },
  { kind: ReplyKind.PromptCompleted, promptId: 'door' },
] as const

describe.each(EMPTY_TABLE_SHAPES)('Lua traps through the serialization fake (empty table as %s)', (emptyTable) => {
  const fake = createSerializationFake(emptyTable)

  it('refuses a table with holes as a sparse list, with its path', () => {
    const holed = fake.crossFromLua(luaTable([[FIRST_INDEX, link('a')], [HOLE_AFTER_INDEX, link('b')]]))
    expect(refusalOf(validateContract(PanelSchema, fake.cross(menu(holed))))).toEqual(['items: sparseList'])
  })

  it('accepts empty items', () => {
    const result = validateContract(PanelSchema, fake.cross(menu([])))
    expect(acceptedValue(result).items).toEqual([])
    expect(unknownFieldsOf(result)).toEqual([])
  })

  it('accepts empty field errors', () => {
    const result = validateContract(FormResultSchema, fake.cross({ outcome: FormOutcome.Rejected, fieldErrors: {} }))
    expect(acceptedValue(result)).toEqual({ outcome: FormOutcome.Rejected, fieldErrors: {} })
  })

  it('refuses a Lua function', () => {
    const crossed = fake.crossFromLua(luaTable([['version', 1], ['kind', 'menu'], ['id', 'main'], ['title', 'Main'], ['items', [link('a', { onSelect: () => undefined })]]]))
    expect(refusalOf(validateContract(PanelSchema, crossed))).toEqual(['items.0.onSelect: functionNotAllowed'])
  })

  it('refuses a fractional maxLength as a wrong type', () => {
    expect(refusalOf(validateContract(PanelSchema, fake.cross(form([textField({ maxLength: FRACTIONAL_MAX_LENGTH })]))))).toEqual(['items.0.maxLength: wrongType'])
  })

  it('keeps the values of fields named 1 and 2 as a record', () => {
    const reply = { kind: ReplyKind.FormSubmitted, panelId: 'add', submissionId: 0, values: { 1: 'first', 2: true } }
    const value = acceptedValue(validateContract(ReplySchema, fake.cross(reply)))
    expect(value).toEqual(reply)
    expect(Array.isArray(value.kind === ReplyKind.FormSubmitted ? value.values : undefined)).toBe(false)
  })

  it.each(replies)('gives back the reply $kind unchanged', (reply) => {
    const result = validateContract(ReplySchema, fake.cross(reply))
    expect(acceptedValue(result)).toEqual(reply)
    expect(hasOwnKey(acceptedValue(result), 'childId')).toBe(hasOwnKey(reply, 'childId'))
    expect(result.status).toBe(ValidationStatus.Accepted)
  })
})
