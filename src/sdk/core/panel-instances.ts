import { createCounterStore } from './counter-store'
import { createKeyedStore } from './keyed-store'

export const PANEL_INSTANCES_MAX = 8

export const ClaimKind = { Claimed: 'claimed', Evicted: 'evicted', Missing: 'missing' } as const

export type Claim<Entry> =
  | { readonly kind: typeof ClaimKind.Claimed; readonly entry: Entry }
  | { readonly kind: typeof ClaimKind.Evicted }
  | { readonly kind: typeof ClaimKind.Missing }

export interface PanelInstances<Entry extends object> {
  add(panelId: string, entry: Entry): Entry | undefined
  oldest(panelId: string): Entry | undefined
  claim(panelId: string): Claim<Entry>
  has(panelId: string, entry: Entry): boolean
  remove(panelId: string, entry: Entry): void
  all(): readonly Entry[]
  clear(): void
}

export function createPanelInstances<Entry extends object>(): PanelInstances<Entry> {
  const queues = createKeyedStore<readonly Entry[]>()
  const evictedCounts = createCounterStore()
  const claimed = new Set<Entry>()

  function add(panelId: string, entry: Entry): Entry | undefined {
    const instances = queues.get(panelId) ?? []
    const evicted = instances.length >= PANEL_INSTANCES_MAX ? instances.find((instance) => !claimed.has(instance)) : undefined
    queues.set(panelId, [...instances.filter((instance) => instance !== evicted), entry])
    if (evicted !== undefined) evictedCounts.increment(panelId)
    return evicted
  }

  function claim(panelId: string): Claim<Entry> {
    if (evictedCounts.consume(panelId)) return { kind: ClaimKind.Evicted }
    const entry = (queues.get(panelId) ?? []).find((instance) => !claimed.has(instance))
    if (entry === undefined) return { kind: ClaimKind.Missing }
    claimed.add(entry)
    return { kind: ClaimKind.Claimed, entry }
  }

  function clear(): void {
    queues.clear()
    evictedCounts.clear()
    claimed.clear()
  }

  function remove(panelId: string, entry: Entry): void {
    claimed.delete(entry)
    const remaining = (queues.get(panelId) ?? []).filter((instance) => instance !== entry)
    if (remaining.length === 0) queues.delete(panelId)
    else queues.set(panelId, remaining)
  }

  return {
    add,
    oldest: (panelId) => queues.get(panelId)?.[0],
    claim,
    has: (panelId, entry) => queues.get(panelId)?.includes(entry) ?? false,
    remove,
    all: () => queues.values().flat(),
    clear,
  }
}
