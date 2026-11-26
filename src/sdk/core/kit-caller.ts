import {
  CallResultSchema,
  CallStatus,
  ContractErrorCode,
  refusedCall,
  type CallResult,
  type ContractError,
  type KitExport,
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

export type KitCaller = (name: KitExport, args: readonly unknown[]) => CallResult

export function createKitCaller(gateway: KitGateway): KitCaller {
  const unreadable = (): CallResult => {
    gateway.warn({ kind: SdkWarningKind.InvalidCallResult, detail: CALL_RESULT_DETAIL })
    return refusedCall([{ path: '', code: ContractErrorCode.WrongType, detail: CALL_RESULT_DETAIL }])
  }

  return (name, args) => {
    let answer: unknown
    try {
      answer = gateway.call(name, args)
    } catch {
      return unreadable()
    }
    const checked = validateContract(CallResultSchema, answer)
    return checked.status === ValidationStatus.Accepted ? checked.value : unreadable()
  }
}
