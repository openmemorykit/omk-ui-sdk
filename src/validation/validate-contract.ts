import { serializedByteLength, type ValueOf } from '@openmemorykit/core/shared'
import * as v from 'valibot'
import { ContractErrorCode, type ContractError } from '../contract'
import { normalizePayload } from './normalize'
import { contractError, PAYLOAD_MAX_BYTES, RefusalDetail, ROOT_PATH } from './payload-limits'
import { translateIssues, type TranslatedIssues } from './translate-issues'
import { findUnknownFields } from './unknown-fields'

export const ValidationStatus = { Accepted: 'accepted', Refused: 'refused' } as const
export type ValidationStatus = ValueOf<typeof ValidationStatus>

export type ValidationResult<Output> =
  | { readonly status: typeof ValidationStatus.Accepted; readonly value: Output; readonly unknownFields: readonly string[] }
  | { readonly status: typeof ValidationStatus.Refused; readonly errors: readonly ContractError[] }

type Refusal = Extract<ValidationResult<never>, { readonly status: typeof ValidationStatus.Refused }>

function refused(errors: readonly ContractError[]): Refusal {
  return { status: ValidationStatus.Refused, errors }
}

function sizeRefusal(value: unknown): ContractError | undefined {
  const bytes = serializedByteLength(value)
  if (bytes === null) return contractError(ContractErrorCode.WrongType, ROOT_PATH, RefusalDetail.NotSerializable)
  return bytes > PAYLOAD_MAX_BYTES ? contractError(ContractErrorCode.TooLarge, ROOT_PATH, RefusalDetail.Bytes) : undefined
}

function refusalErrors({ errors, unknownFields }: TranslatedIssues): readonly ContractError[] {
  return errors.length > 0 ? errors : unknownFields.map((path) => contractError(ContractErrorCode.WrongType, path))
}

export function validateContract<Schema extends v.GenericSchema>(schema: Schema, payload: unknown): ValidationResult<v.InferOutput<Schema>> {
  const normalized = normalizePayload(payload)
  if (!normalized.ok) return refused(normalized.errors)
  const oversized = sizeRefusal(normalized.value)
  if (oversized !== undefined) return refused([oversized])
  const parsed = v.safeParse(schema, normalized.value)
  if (!parsed.success) return refused(refusalErrors(translateIssues(parsed.issues)))
  return { status: ValidationStatus.Accepted, value: parsed.output, unknownFields: findUnknownFields(normalized.value, parsed.output) }
}
