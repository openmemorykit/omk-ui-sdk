import * as v from 'valibot'
import { listOf } from './collections'
import { boundedText, oneOf, readonlyObject, readonlyUnion } from './identifiers'
import { ERROR_DETAIL_MAX_LENGTH, ERROR_PATH_MAX_LENGTH, MAX_REPORTED_ERRORS } from './limits'
import { CallStatus, ContractErrorCode } from './vocabularies'

const strict = ContractErrorCode.WrongType

export const ContractErrorSchema = readonlyObject({
  path: boundedText(ERROR_PATH_MAX_LENGTH),
  code: oneOf(ContractErrorCode),
  detail: v.exactOptional(boundedText(ERROR_DETAIL_MAX_LENGTH)),
})
export type ContractError = v.InferOutput<typeof ContractErrorSchema>

export const CallResultSchema = readonlyUnion(
  v.variant(
    'status',
    [
      v.object({ status: v.literal(CallStatus.Done, ContractErrorCode.UnknownValue) }, strict),
      v.object({ status: v.literal(CallStatus.Refused, ContractErrorCode.UnknownValue), errors: listOf(ContractErrorSchema, MAX_REPORTED_ERRORS) }, strict),
    ],
    ContractErrorCode.UnknownValue,
  ),
)
export type CallResult = v.InferOutput<typeof CallResultSchema>

export const CALL_DONE: CallResult = Object.freeze({ status: CallStatus.Done })

export function refusedCall(errors: readonly ContractError[]): CallResult {
  return { status: CallStatus.Refused, errors: errors.slice(0, MAX_REPORTED_ERRORS) }
}
