export const REPLY_QUEUE_MAX_LENGTH = 1000

export interface ReplyQueue<Item> {
  push(item: Item): boolean
  clear(): void
}

export function createReplyQueue<Item>(defer: (task: () => void) => void, deliver: (item: Item) => void): ReplyQueue<Item> {
  const pending: Item[] = []
  let generation = 0

  function deliverNext(scheduledIn: number): void {
    const next = scheduledIn === generation ? pending.shift() : undefined
    if (next !== undefined) deliver(next)
  }

  return {
    push: (item) => {
      if (pending.length >= REPLY_QUEUE_MAX_LENGTH) return false
      pending.push(item)
      const scheduledIn = generation
      defer(() => deliverNext(scheduledIn))
      return true
    },
    clear: () => {
      generation += 1
      pending.length = 0
    },
  }
}
