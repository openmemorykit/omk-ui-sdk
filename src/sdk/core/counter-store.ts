import { createKeyedStore } from './keyed-store'

export interface CounterStore {
  increment(key: string): void
  pending(key: string): boolean
  consume(key: string): boolean
  clear(): void
}

export function createCounterStore(): CounterStore {
  const counts = createKeyedStore<number>()
  return {
    increment: (key) => counts.set(key, (counts.get(key) ?? 0) + 1),
    pending: (key) => (counts.get(key) ?? 0) > 0,
    consume: (key) => {
      const count = counts.get(key) ?? 0
      if (count === 0) return false
      if (count === 1) counts.delete(key)
      else counts.set(key, count - 1)
      return true
    },
    clear: () => counts.clear(),
  }
}
