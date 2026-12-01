import type * as v from 'valibot'
import {
  CallResultSchema,
  CallStatus,
  ContractErrorCode,
  refusedCall,
  type CallResult,
  type ContractError,
  type KitExport,
  type KitQuery,
} from '../../contract'
import { validateContract, ValidationStatus } from '../../validation'
import { SdkWarningKind, type KitGateway } from './kit-gateway'

const CALL_RESULT_DETAIL = 'callResult'
const WARNING_DETAIL_MAX_LENGTH = 300

export function describeErrors(errors: readonly ContractError[]): string {
  const first = errors[0]
  return first === undefined ? 'unknown' : `${first.path}: ${first.code}`.slice(0, WARNING_DETAIL_MAX_LENGTH)
}

export function isDone(result: CallResult): boolean {
  return result.status === CallStatus.Done
}

export function readAnswer<Schema extends v.GenericSchema>(
  gateway: KitGateway,
  name: KitExport | KitQuery,
  args: readonly unknown[],
  schema: Schema,
  warningDetail: string,
): v.InferOutput<Schema> | undefined {
  let answer: unknown
  try {
    answer = gateway.call(name, args)
  } catch {
    answer = undefined
  }
  const checked = validateContract(schema, answer)
  if (checked.status === ValidationStatus.Accepted) return checked.value
  gateway.warn({ kind: SdkWarningKind.InvalidCallResult, detail: warningDetail })
  return undefined
}

export type KitCaller = (name: KitExport, args: readonly unknown[]) => CallResult

export function createKitCaller(gateway: KitGateway): KitCaller {
  return (name, args) =>
    readAnswer(gateway, name, args, CallResultSchema, CALL_RESULT_DETAIL) ??
    refusedCall([{ path: '', code: ContractErrorCode.WrongType, detail: CALL_RESULT_DETAIL }])
}
