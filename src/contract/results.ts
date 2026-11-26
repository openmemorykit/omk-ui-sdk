import * as v from 'valibot'
import { listOf } from './collections'
import { oneOf } from './identifiers'
import { MAX_REPORTED_ERRORS } from './limits'
import { CallStatus, ContractErrorCode } from './vocabularies'

const strict = ContractErrorCode.WrongType

export const ContractErrorSchema = v.strictObject(
  { path: v.string(strict), code: oneOf(ContractErrorCode), detail: v.exactOptional(v.string(strict)) },
  strict,
)
export type ContractError = v.InferOutput<typeof ContractErrorSchema>

export const CallResultSchema = v.variant(
  'status',
  [
    v.strictObject({ status: v.literal(CallStatus.Done, ContractErrorCode.UnknownValue) }, strict),
    v.strictObject({ status: v.literal(CallStatus.Refused, ContractErrorCode.UnknownValue), errors: listOf(ContractErrorSchema, MAX_REPORTED_ERRORS) }, strict),
  ],
  ContractErrorCode.UnknownValue,
)
export type CallResult = v.InferOutput<typeof CallResultSchema>

export const CALL_DONE: CallResult = { status: CallStatus.Done }

export function refusedCall(errors: readonly ContractError[]): CallResult {
  return { status: CallStatus.Refused, errors }
}
