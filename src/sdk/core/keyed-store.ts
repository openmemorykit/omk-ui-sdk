export interface KeyedStore<Value> {
  get(key: string): Value | undefined
  set(key: string, value: Value): void
  delete(key: string): void
  take(key: string): Value | undefined
  values(): readonly Value[]
  clear(): void
}

export function createKeyedStore<Value>(): KeyedStore<Value> {
  const entries = new Map<string, Value>()
  return {
    get: (key) => entries.get(key),
    set: (key, value) => void entries.set(key, value),
    delete: (key) => void entries.delete(key),
    take: (key) => {
      const value = entries.get(key)
      entries.delete(key)
      return value
    },
    values: () => Array.from(entries.values()),
    clear: () => entries.clear(),
  }
}
