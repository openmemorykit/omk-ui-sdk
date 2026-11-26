import { describe, expect, it } from 'vitest'
import { ContractErrorCode, type ContractError } from '@openmemorykit/ui/contract'
import { createCounterStore } from '../../../src/sdk/core/counter-store'
import { describeErrors } from '../../../src/sdk/core/kit-caller'
import { createPanelInstances } from '../../../src/sdk/core/panel-instances'

const FIRST_KEY = 'shop'
const SECOND_KEY = 'garage'
const SAMPLE_ERROR: ContractError = { path: 'items.0.id', code: ContractErrorCode.Missing }

describe('counter store: counts above one', () => {
  it('consumes one count at a time and keeps the key pending until the last one', () => {
    const counters = createCounterStore()
    counters.increment(FIRST_KEY)
    counters.increment(FIRST_KEY)
    counters.increment(SECOND_KEY)
    expect(counters.consume(FIRST_KEY)).toBe(true)
    expect(counters.pending(FIRST_KEY)).toBe(true)
    expect(counters.consume(FIRST_KEY)).toBe(true)
    expect(counters.pending(FIRST_KEY)).toBe(false)
    expect(counters.consume(FIRST_KEY)).toBe(false)
    expect(counters.pending(SECOND_KEY)).toBe(true)
  })
})

describe('describeErrors', () => {
  it('names the path and code of the first error', () => {
    expect(describeErrors([SAMPLE_ERROR])).toBe('items.0.id: missing')
  })

  it('reports an unknown cause when there is no error at all', () => {
    expect(describeErrors([])).toBe('unknown')
  })
})

describe('panel instances: unknown panel id', () => {
  it('has nothing for a panel that was never added and ignores its removal', () => {
    const instances = createPanelInstances<object>()
    const stranger = {}
    expect(instances.has(FIRST_KEY, stranger)).toBe(false)
    instances.remove(FIRST_KEY, stranger)
    expect(instances.all()).toEqual([])
  })
})
