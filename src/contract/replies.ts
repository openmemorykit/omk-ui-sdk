import * as v from 'valibot'
import { recordOf } from './collections'
import { FlagSchema, IdentifierSchema, oneOf } from './identifiers'
import { FIELD_MAX_LENGTH_MAX, PANEL_MAX_ITEMS } from './limits'
import { CloseReason, ContractErrorCode, ReplyKind } from './vocabularies'

const strict = ContractErrorCode.WrongType
const kindOf = <Kind extends ReplyKind>(kind: Kind): v.LiteralSchema<Kind, ContractErrorCode> => v.literal(kind, ContractErrorCode.UnknownValue)

const TextValueSchema = v.pipe(v.string(strict), v.maxLength(FIELD_MAX_LENGTH_MAX, ContractErrorCode.TooLong))

export const FieldValueSchema: v.GenericSchema<unknown, string | boolean> = v.lazy((input) => (typeof input === 'boolean' ? FlagSchema : TextValueSchema))
export type FieldValue = v.InferOutput<typeof FieldValueSchema>

const SubmissionIdSchema = v.pipe(v.number(strict), v.safeInteger(strict), v.minValue(0, ContractErrorCode.OutOfRange))

export const ReplySchema = v.variant(
  'kind',
  [
    v.strictObject({ kind: kindOf(ReplyKind.ItemSelected), panelId: IdentifierSchema, itemId: IdentifierSchema }, strict),
    v.strictObject({ kind: kindOf(ReplyKind.ValueChanged), panelId: IdentifierSchema, itemId: IdentifierSchema, value: FieldValueSchema }, strict),
    v.strictObject(
      { kind: kindOf(ReplyKind.FormSubmitted), panelId: IdentifierSchema, submissionId: SubmissionIdSchema, values: recordOf(FieldValueSchema, PANEL_MAX_ITEMS) },
      strict,
    ),
    v.strictObject({ kind: kindOf(ReplyKind.ConfirmAnswered), confirmId: IdentifierSchema, confirmed: FlagSchema }, strict),
    v.strictObject({ kind: kindOf(ReplyKind.PanelClosed), panelId: IdentifierSchema, reason: oneOf(CloseReason) }, strict),
    v.strictObject({ kind: kindOf(ReplyKind.RadialSelected), entryId: IdentifierSchema, childId: v.exactOptional(IdentifierSchema) }, strict),
    v.strictObject({ kind: kindOf(ReplyKind.PromptCompleted), promptId: IdentifierSchema }, strict),
  ],
  ContractErrorCode.UnknownValue,
)
export type Reply = v.InferOutput<typeof ReplySchema>
