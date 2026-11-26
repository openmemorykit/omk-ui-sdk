import { inspectShape, ShapeRefusal } from '@openmemorykit/core/shared'
import { ContractErrorCode, MAX_REPORTED_ERRORS, type ContractError } from '../contract'
import { joinPath, type PathStep } from './field-paths'
import { contractError, PAYLOAD_SHAPE_LIMITS, RefusalDetail, ROOT_PATH } from './payload-limits'

export type NormalizeResult =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly errors: readonly ContractError[] }

type Container = Record<PathStep, unknown>

interface Pending {
  readonly source: object
  readonly copy: Container
  readonly parent: Pending | undefined
  readonly key: PathStep
  readonly depth: number
}

const PROTOTYPE_KEY = '__proto__'
const NOT_SERIALIZABLE: NormalizeResult = Object.freeze({
  ok: false,
  errors: Object.freeze([contractError(ContractErrorCode.WrongType, ROOT_PATH, RefusalDetail.NotSerializable)]),
})

function tooLarge(detail: RefusalDetail): NormalizeResult {
  return { ok: false, errors: [contractError(ContractErrorCode.TooLarge, ROOT_PATH, detail)] }
}

function shapeRefusal(payload: unknown): NormalizeResult | undefined {
  const verdict = inspectShape(payload, PAYLOAD_SHAPE_LIMITS)
  if (verdict.ok) return undefined
  return tooLarge(verdict.refusal === ShapeRefusal.Depth ? RefusalDetail.Depth : RefusalDetail.Nodes)
}

function isContainer(value: unknown): value is object {
  return typeof value === 'object' && value !== null
}

function isPlainContainer(value: object): boolean {
  const prototype = Object.getPrototypeOf(value) as object | null
  if (Array.isArray(value)) return prototype === Array.prototype
  return prototype === Object.prototype || prototype === null
}

function refusedCode(value: unknown): ContractErrorCode | undefined {
  if (typeof value === 'function') return ContractErrorCode.FunctionNotAllowed
  return isContainer(value) && !isPlainContainer(value) ? ContractErrorCode.WrongType : undefined
}

function shellOf(source: object): Container {
  return (Array.isArray(source) ? [] : {}) as Container
}

function pathOf(parent: Pending, key: PathStep): string {
  const steps: PathStep[] = [key]
  for (let node: Pending | undefined = parent; node.parent !== undefined; node = node.parent) steps.push(node.key)
  return joinPath(steps.reverse())
}

function forEachChild(source: object, visit: (child: unknown, key: PathStep) => boolean): void {
  if (Array.isArray(source)) {
    for (let index = 0; index < source.length; index += 1) if (!visit((source as readonly unknown[])[index], index)) return
    return
  }
  const record = source as Readonly<Record<string, unknown>>
  for (const key of Object.keys(record)) {
    const child = record[key]
    if (child !== null && child !== undefined && !visit(child, key)) return
  }
}

function normalizeContainer(payload: object): NormalizeResult {
  const root: Pending = { source: payload, copy: shellOf(payload), parent: undefined, key: ROOT_PATH, depth: 1 }
  const queue: Pending[] = [root]
  const errors: ContractError[] = []
  let nodes = 1
  let overflow: RefusalDetail | undefined
  for (let head = 0; head < queue.length && errors.length < MAX_REPORTED_ERRORS && overflow === undefined; head += 1) {
    const current = queue[head] as Pending
    const copy = current.copy
    forEachChild(current.source, (child, key) => {
      nodes += 1
      if (nodes > PAYLOAD_SHAPE_LIMITS.maxNodes) overflow = RefusalDetail.Nodes
      else if (isContainer(child) && current.depth >= PAYLOAD_SHAPE_LIMITS.maxDepth) overflow = RefusalDetail.Depth
      if (overflow !== undefined || errors.length >= MAX_REPORTED_ERRORS) return false
      const refused = refusedCode(child)
      if (refused !== undefined) errors.push(contractError(refused, pathOf(current, key)))
      else {
        const value = isContainer(child) ? shellOf(child) : child
        if (key === PROTOTYPE_KEY) Object.defineProperty(copy, key, { value, enumerable: true, writable: true, configurable: true })
        else copy[key] = value
        if (isContainer(child)) queue.push({ source: child, copy: value as Container, parent: current, key, depth: current.depth + 1 })
      }
      return true
    })
  }
  if (overflow !== undefined) return tooLarge(overflow)
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: root.copy }
}

function normalizeShaped(payload: unknown): NormalizeResult {
  const refused = refusedCode(payload)
  if (refused !== undefined) return { ok: false, errors: [contractError(refused, ROOT_PATH)] }
  return isContainer(payload) ? normalizeContainer(payload) : { ok: true, value: payload }
}

export function normalizePayload(payload: unknown): NormalizeResult {
  try {
    return shapeRefusal(payload) ?? normalizeShaped(payload)
  } catch {
    return NOT_SERIALIZABLE
  }
}
