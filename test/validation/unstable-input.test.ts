import { describe, expect, it } from 'vitest'
import { PanelSchema } from '@openmemorykit/ui/contract'
import { normalizePayload, validateContract, type NormalizeResult } from '@openmemorykit/ui/validation'
import { menu, timeIt } from '../contract/helpers'
import { describeErrors, refusalOf } from './helpers'

const READ_GUARD = 200_000
const GROWN_KEY_COUNT = 200_000
const BUDGET_MS = 50
const PASSES = 3

function errorsOf(result: NormalizeResult): readonly string[] {
  return result.ok ? [] : describeErrors(result.errors)
}

function cycleAfterFirstRead(): Record<string, unknown> {
  const target: Record<string, unknown> = {}
  let reads = 0
  Object.defineProperty(target, 'extra', {
    enumerable: true,
    get: () => {
      reads += 1
      return reads === 1 || reads > READ_GUARD ? 0 : target
    },
  })
  return target
}

function growingAfterFirstRead(): Record<string, unknown> {
  let reads = 0
  const nextLevel = (): Record<string, unknown> =>
    Object.defineProperty({}, 'extra', {
      enumerable: true,
      get: () => {
        reads += 1
        return reads === 1 || reads > READ_GUARD ? 0 : nextLevel()
      },
    })
  return nextLevel()
}

function keysGrowingAfterFirstListing(): object {
  let listings = 0
  return new Proxy({}, {
    ownKeys: () => {
      listings += 1
      return listings === 1 ? ['a'] : Array.from({ length: GROWN_KEY_COUNT }, (_unused, index) => `k${index}`)
    },
    getOwnPropertyDescriptor: () => ({ value: 0, enumerable: true, configurable: true, writable: true }),
    get: () => 0,
  })
}

describe('inputs that change between two readings', () => {
  it('refuses a getter that gives a cycle after the shape guard', () => {
    expect(errorsOf(normalizePayload(cycleAfterFirstRead()))).toEqual([': tooLarge (depth)'])
    expect(timeIt(() => normalizePayload(cycleAfterFirstRead()), PASSES)).toBeLessThan(BUDGET_MS)
  })

  it('refuses a getter that gives a deeper level at each reading', () => {
    expect(errorsOf(normalizePayload(growingAfterFirstRead()))).toEqual([': tooLarge (depth)'])
    expect(timeIt(() => normalizePayload(growingAfterFirstRead()), PASSES)).toBeLessThan(BUDGET_MS)
  })

  it('refuses a proxy whose keys grow after the shape guard', () => {
    expect(errorsOf(normalizePayload(keysGrowingAfterFirstListing()))).toEqual([': tooLarge (nodes)'])
  })

  it('refuses the same inputs through validateContract', () => {
    expect(refusalOf(validateContract(PanelSchema, menu([], { extra: cycleAfterFirstRead() })))).toEqual([': tooLarge (depth)'])
  })
})
