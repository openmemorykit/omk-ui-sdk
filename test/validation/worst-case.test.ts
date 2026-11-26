import { describe, expect, it } from 'vitest'
import { CALL_MAX_BYTES, MAX_REPORTED_ERRORS, PANEL_MAX_ITEMS, PanelSchema } from '@openmemorykit/ui/contract'
import { normalizePayload, validateContract, ValidationStatus } from '@openmemorykit/ui/validation'
import { countFrom, link, menu, timeIt } from '../contract/helpers'
import { nestedArrays, refusalOf, unknownFieldsOf } from './helpers'

const REFUSAL_BUDGET_MS = 50
const WIDE_OBJECT_BUDGET_MS = 300
const FULL_PASS_BUDGET_MS = 100
const NODE_WALK_BUDGET_MS = 150
const PASSES = 5
const DEEPEST = 100_000
const SHALLOW_REFUSED_DEPTH = 18
const MEDIUM_REFUSED_DEPTH = 30
const DEEP_REFUSED_DEPTH = 10_000
const DEPTHS = [SHALLOW_REFUSED_DEPTH, MEDIUM_REFUSED_DEPTH, DEEP_REFUSED_DEPTH, DEEPEST] as const
const WIDE_KEY_COUNT = 200_000
const LONG_STRING_LENGTH = 300_000
const NODE_FILLER_COUNT = 131_000
const UNKNOWN_KEYS_PER_ITEM = 19
const WIDE_TEXT_LENGTH = 180

function wideObject(keyCount: number): Readonly<Record<string, number>> {
  return Object.fromEntries(countFrom(keyCount).map((index) => [`k${index}`, index]))
}

function itemWithUnknownKeys(index: number): Record<string, unknown> {
  return link(`l${index}`, Object.fromEntries(countFrom(UNKNOWN_KEYS_PER_ITEM).map((key) => [`u${key}`, 0])))
}

describe('worst cases, all refused without throwing', () => {
  it.each(DEPTHS)('refuses arrays nested %i levels deep with NaN at the bottom', (depth) => {
    const payload = nestedArrays(depth, Number.NaN)
    expect(refusalOf(validateContract(PanelSchema, payload))).toEqual([': tooLarge (depth)'])
    expect(timeIt(() => validateContract(PanelSchema, payload), PASSES)).toBeLessThan(REFUSAL_BUDGET_MS)
  })

  it('refuses an object that contains itself', () => {
    const looping: Record<string, unknown> = { ...menu([]) }
    looping.items = [looping]
    expect(refusalOf(validateContract(PanelSchema, looping))).toEqual([': tooLarge (depth)'])
    expect(timeIt(() => validateContract(PanelSchema, looping), PASSES)).toBeLessThan(REFUSAL_BUDGET_MS)
  })

  it('refuses an object of 200 000 keys under an unknown key', () => {
    const payload = menu([], { extra: wideObject(WIDE_KEY_COUNT) })
    expect(refusalOf(validateContract(PanelSchema, payload))).toEqual([': tooLarge (nodes)'])
    expect(timeIt(() => validateContract(PanelSchema, payload), PASSES)).toBeLessThan(WIDE_OBJECT_BUDGET_MS)
  })

  it('refuses a string of 300 000 characters', () => {
    const payload = menu([], { title: 'x'.repeat(LONG_STRING_LENGTH) })
    expect(refusalOf(validateContract(PanelSchema, payload))).toEqual([': tooLarge (bytes)'])
    expect(timeIt(() => validateContract(PanelSchema, payload), PASSES)).toBeLessThan(REFUSAL_BUDGET_MS)
  })

  it('reports at most 20 errors for 1 000 invalid items', () => {
    const payload = menu(countFrom(PANEL_MAX_ITEMS).map((index) => link(`L${index}`, { label: index })))
    const result = validateContract(PanelSchema, payload)
    expect(result.status).toBe(ValidationStatus.Refused)
    expect(refusalOf(result)).toHaveLength(MAX_REPORTED_ERRORS)
    expect(timeIt(() => validateContract(PanelSchema, payload), PASSES)).toBeLessThan(REFUSAL_BUDGET_MS)
  })

  it('refuses 100 000 levels in normalizePayload alone without a RangeError', () => {
    const payload = nestedArrays(DEEPEST, 0)
    expect(() => normalizePayload(payload)).not.toThrow()
    expect(normalizePayload(payload).ok).toBe(false)
    expect(timeIt(() => normalizePayload(payload), PASSES)).toBeLessThan(REFUSAL_BUDGET_MS)
  })
})

describe('worst cases that reach every step', () => {
  it('walks 131 000 nodes under an unknown key, just under every limit', () => {
    const payload = menu([link('a')], { extra: countFrom(NODE_FILLER_COUNT).map(() => 0) })
    expect(JSON.stringify(payload).length).toBeLessThanOrEqual(CALL_MAX_BYTES)
    expect(unknownFieldsOf(validateContract(PanelSchema, payload))).toEqual(['extra'])
    expect(timeIt(() => validateContract(PanelSchema, payload), PASSES)).toBeLessThan(NODE_WALK_BUDGET_MS)
  })

  it('compares 1 000 items carrying 19 unknown keys each', () => {
    const payload = menu(countFrom(PANEL_MAX_ITEMS).map(itemWithUnknownKeys))
    expect(JSON.stringify(payload).length).toBeLessThanOrEqual(CALL_MAX_BYTES)
    expect(unknownFieldsOf(validateContract(PanelSchema, payload))).toHaveLength(UNKNOWN_KEYS_PER_ITEM)
    expect(timeIt(() => validateContract(PanelSchema, payload), PASSES)).toBeLessThan(FULL_PASS_BUDGET_MS)
  })

  it('accepts the largest valid panel under the size limit', () => {
    const payload = menu(countFrom(PANEL_MAX_ITEMS).map((index) => link(`l${index}`, { description: 'x'.repeat(WIDE_TEXT_LENGTH) })))
    expect(JSON.stringify(payload).length).toBeLessThanOrEqual(CALL_MAX_BYTES)
    expect(validateContract(PanelSchema, payload).status).toBe(ValidationStatus.Accepted)
    expect(timeIt(() => validateContract(PanelSchema, payload), PASSES)).toBeLessThan(FULL_PASS_BUDGET_MS)
  })
})
