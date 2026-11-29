export interface Cell<Value> {
  get(): Value
  set(value: Value): void
}

export interface Cursor {
  take<Item>(items: readonly Item[]): readonly Item[]
}

export function createCell<Value>(initial: Value): Cell<Value> {
  let current = initial
  return {
    get: () => current,
    set: (value) => {
      current = value
    },
  }
}

export function createCursor(): Cursor {
  let seen = 0
  return {
    take: (items) => {
      const fresh = items.slice(seen)
      seen = items.length
      return fresh
    },
  }
}
