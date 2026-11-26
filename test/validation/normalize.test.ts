import { describe, expect, it } from 'vitest'
import { ContractErrorCode, MAX_REPORTED_ERRORS } from '@openmemorykit/ui/contract'
import { normalizePayload, PAYLOAD_SHAPE_LIMITS, RefusalDetail, type NormalizeResult } from '@openmemorykit/ui/validation'
import { countFrom, nested } from '../contract/helpers'
import { describeErrors, hasOwnKey, nestedArrays } from './helpers'

const SHAPE_MAX_DEPTH = 16
const SHAPE_MAX_NODES = 131_072
const VIEW_LENGTH = 8
const EXTRA_FUNCTIONS = 10
const FIRST_REPORTED = 3

function errorsOf(result: NormalizeResult): readonly string[] {
  return result.ok ? [] : describeErrors(result.errors)
}

function valueOf(result: NormalizeResult): unknown {
  if (!result.ok) throw new Error(`refused: ${errorsOf(result).join(', ')}`)
  return result.value
}

describe('payload limits', () => {
  it('keeps the shape limits and the refusal details of the contract', () => {
    expect(PAYLOAD_SHAPE_LIMITS).toEqual({ maxDepth: SHAPE_MAX_DEPTH, maxNodes: SHAPE_MAX_NODES })
    expect(RefusalDetail).toEqual({ Depth: 'depth', Nodes: 'nodes', Bytes: 'bytes', NotSerializable: 'notSerializable' })
  })
})

describe('normalizePayload', () => {
  it('removes null and undefined under object keys, at every level, without touching the input', () => {
    const payload = { title: 'Main', subtitle: null, extra: undefined, items: [{ id: 'a', icon: null }, null], nested: { deep: { gone: null, kept: 0 } } }
    const snapshot = JSON.stringify(payload)
    expect(valueOf(normalizePayload(payload))).toEqual({ title: 'Main', items: [{ id: 'a' }, null], nested: { deep: { kept: 0 } } })
    expect(JSON.stringify(payload)).toBe(snapshot)
    expect(hasOwnKey(payload, 'subtitle')).toBe(true)
  })

  it('returns fresh containers', () => {
    const payload = { items: [{ id: 'a' }] }
    const value = valueOf(normalizePayload(payload)) as typeof payload
    expect(value).not.toBe(payload)
    expect(value.items).not.toBe(payload.items)
    expect(value.items[0]).not.toBe(payload.items[0])
  })

  it('keeps primitives and a null root as they are', () => {
    expect(valueOf(normalizePayload('text'))).toBe('text')
    expect(valueOf(normalizePayload(null))).toBeNull()
    expect(valueOf(normalizePayload(undefined))).toBeUndefined()
  })

  it('keeps an own __proto__ key as an own key of a plain object', () => {
    const value = valueOf(normalizePayload(JSON.parse('{"__proto__":{"polluted":true},"a":1}'))) as Record<string, unknown>
    expect(hasOwnKey(value, '__proto__')).toBe(true)
    expect(Object.getPrototypeOf(value)).toBe(Object.prototype)
    expect(Object.keys(value)).toEqual(['__proto__', 'a'])
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })

  it('refuses a function at the root, in a list and under an unknown key, with its path', () => {
    expect(errorsOf(normalizePayload(() => undefined))).toEqual([': functionNotAllowed'])
    expect(errorsOf(normalizePayload({ items: [{ id: 'a' }, () => undefined] }))).toEqual(['items.1: functionNotAllowed'])
    expect(errorsOf(normalizePayload({ extra: { deep: { handler: () => undefined } } }))).toEqual(['extra.deep.handler: functionNotAllowed'])
  })

  it('reports functions in document order and at most 20 of them', () => {
    const payload = { first: () => undefined, list: countFrom(MAX_REPORTED_ERRORS + EXTRA_FUNCTIONS).map(() => () => undefined) }
    const errors = errorsOf(normalizePayload(payload))
    expect(errors).toHaveLength(MAX_REPORTED_ERRORS)
    expect(errors.slice(0, FIRST_REPORTED)).toEqual(['first: functionNotAllowed', 'list.0: functionNotAllowed', 'list.1: functionNotAllowed'])
  })

  it('refuses typed views and data views with their path', () => {
    expect(errorsOf(normalizePayload({ data: new Uint8Array(VIEW_LENGTH) }))).toEqual(['data: wrongType'])
    expect(errorsOf(normalizePayload([0, new DataView(new ArrayBuffer(VIEW_LENGTH))]))).toEqual(['1: wrongType'])
  })

  it('accepts 16 levels and refuses 17 as too deep', () => {
    expect(normalizePayload(nestedArrays(SHAPE_MAX_DEPTH, 0)).ok).toBe(true)
    expect(errorsOf(normalizePayload(nestedArrays(SHAPE_MAX_DEPTH + 1, 0)))).toEqual([': tooLarge (depth)'])
    expect(errorsOf(normalizePayload(nested(SHAPE_MAX_DEPTH + 1, 'child')))).toEqual([': tooLarge (depth)'])
  })

  it('accepts 131 072 nodes and refuses 131 073', () => {
    expect(normalizePayload(countFrom(SHAPE_MAX_NODES - 1)).ok).toBe(true)
    expect(errorsOf(normalizePayload(countFrom(SHAPE_MAX_NODES)))).toEqual([': tooLarge (nodes)'])
  })

  it('refuses an object that contains itself as too deep', () => {
    const looping: Record<string, unknown> = { id: 'a' }
    looping.self = looping
    expect(errorsOf(normalizePayload(looping))).toEqual([': tooLarge (depth)'])
  })

  it('refuses an input that throws while it is read, without throwing', () => {
    const throwing = Object.defineProperty({}, 'label', { enumerable: true, get: () => { throw new Error('read') } })
    const proxy = new Proxy({}, { ownKeys: () => { throw new Error('keys') } })
    expect(errorsOf(normalizePayload({ item: throwing }))).toEqual([': wrongType (notSerializable)'])
    expect(errorsOf(normalizePayload(proxy))).toEqual([': wrongType (notSerializable)'])
  })

  it('names the shape refusal codes from the contract vocabulary', () => {
    const result = normalizePayload(nestedArrays(SHAPE_MAX_DEPTH + 1, 0))
    expect(result.ok ? undefined : result.errors[0]?.code).toBe(ContractErrorCode.TooLarge)
  })
})
