import * as v from 'valibot'
import { DescriptionSchema, integerBetween, oneOf, readonlyUnion } from './identifiers'
import { FIELD_MAX_LENGTH_MAX, FIELD_MAX_LENGTH_MIN } from './limits'
import { ContractErrorCode, RuleKind, TextFormat } from './vocabularies'

const message = v.exactOptional(DescriptionSchema)

export const RuleSchema = readonlyUnion(v.variant(
  'kind',
  [
    v.object({ kind: v.literal(RuleKind.Required, ContractErrorCode.UnknownValue), message }, ContractErrorCode.WrongType),
    v.object(
      {
        kind: v.literal(RuleKind.MinLength, ContractErrorCode.UnknownValue),
        min: integerBetween(FIELD_MAX_LENGTH_MIN, FIELD_MAX_LENGTH_MAX),
        message,
      },
      ContractErrorCode.WrongType,
    ),
    v.object({ kind: v.literal(RuleKind.Format, ContractErrorCode.UnknownValue), format: oneOf(TextFormat), message }, ContractErrorCode.WrongType),
  ],
  ContractErrorCode.UnknownValue,
))
export type Rule = v.InferOutput<typeof RuleSchema>
