export const REPLY_QUEUE_MAX_LENGTH = 1000

export interface ReplyQueue<Item> {
  push(item: Item): boolean
  clear(): void
}

export function createReplyQueue<Item>(defer: (task: () => void) => void, deliver: (item: Item) => void): ReplyQueue<Item> {
  const pending: Item[] = []

  function deliverNext(): void {
    const next = pending.shift()
    if (next !== undefined) deliver(next)
  }

  return {
    push: (item) => {
      if (pending.length >= REPLY_QUEUE_MAX_LENGTH) return false
      pending.push(item)
      defer(deliverNext)
      return true
    },
    clear: () => void (pending.length = 0),
  }
}
