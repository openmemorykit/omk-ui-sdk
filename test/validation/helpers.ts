import type { ContractError } from '@openmemorykit/ui/contract'
import { ValidationStatus, type ValidationResult } from '@openmemorykit/ui/validation'

export function nestedArrays(depth: number, bottom: unknown): unknown {
  return Array.from({ length: depth }).reduce<unknown>((inner) => [inner], bottom)
}

export function withoutKey(source: Readonly<Record<string, unknown>>, key: string): Record<string, unknown> {
  return Object.fromEntries(Object.entries(source).filter(([entryKey]) => entryKey !== key))
}

export function describeErrors(errors: readonly ContractError[]): readonly string[] {
  return errors.map((error) => (error.detail === undefined ? `${error.path}: ${error.code}` : `${error.path}: ${error.code} (${error.detail})`))
}

export function refusalOf(result: ValidationResult<unknown>): readonly string[] {
  return result.status === ValidationStatus.Refused ? describeErrors(result.errors) : []
}

export function acceptedValue<Output>(result: ValidationResult<Output>): Output {
  if (result.status !== ValidationStatus.Accepted) throw new Error(`refused: ${refusalOf(result).join(', ')}`)
  return result.value
}

export function unknownFieldsOf(result: ValidationResult<unknown>): readonly string[] {
  if (result.status !== ValidationStatus.Accepted) throw new Error(`refused: ${refusalOf(result).join(', ')}`)
  return result.unknownFields
}

export function hasOwnKey(target: unknown, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(target, key)
}
