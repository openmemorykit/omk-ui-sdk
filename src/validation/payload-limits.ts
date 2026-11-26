import type { ShapeLimits, ValueOf } from '@openmemorykit/core/shared'
import { CALL_MAX_BYTES, type ContractError, type ContractErrorCode } from '../contract'

export const PAYLOAD_SHAPE_LIMITS: ShapeLimits = Object.freeze({ maxDepth: 16, maxNodes: 131_072 })
export const PAYLOAD_MAX_BYTES = CALL_MAX_BYTES

export const RefusalDetail = { Depth: 'depth', Nodes: 'nodes', Bytes: 'bytes', NotSerializable: 'notSerializable' } as const
export type RefusalDetail = ValueOf<typeof RefusalDetail>

export const ROOT_PATH = ''

export function contractError(code: ContractErrorCode, path: string, detail?: string): ContractError {
  return detail === undefined ? { path, code } : { path, code, detail }
}
