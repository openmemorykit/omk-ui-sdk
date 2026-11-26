import { createCounterStore, type CounterStore } from './counter-store'
import { createKeyedStore, type KeyedStore } from './keyed-store'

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
  peek(panelId: string): Claim<Entry>
  has(panelId: string, entry: Entry): boolean
  remove(panelId: string, entry: Entry): void
  all(): readonly Entry[]
  clear(): void
}

function unclaimedOf<Entry>(instances: readonly Entry[] | undefined, claimed: ReadonlySet<Entry>): readonly Entry[] {
  return (instances ?? []).filter((instance) => !claimed.has(instance))
}

interface Claims<Entry> {
  readonly peek: (panelId: string) => Claim<Entry>
  readonly claim: (panelId: string) => Claim<Entry>
}

function createClaims<Entry>(queues: KeyedStore<readonly Entry[]>, evictedCounts: CounterStore, claimed: Set<Entry>): Claims<Entry> {
  function peek(panelId: string): Claim<Entry> {
    if (evictedCounts.pending(panelId)) return { kind: ClaimKind.Evicted }
    const entry = unclaimedOf(queues.get(panelId), claimed)[0]
    return entry === undefined ? { kind: ClaimKind.Missing } : { kind: ClaimKind.Claimed, entry }
  }

  function claim(panelId: string): Claim<Entry> {
    if (evictedCounts.consume(panelId)) return { kind: ClaimKind.Evicted }
    const found = peek(panelId)
    if (found.kind === ClaimKind.Claimed) claimed.add(found.entry)
    return found
  }

  return { peek, claim }
}

export function createPanelInstances<Entry extends object>(): PanelInstances<Entry> {
  const queues = createKeyedStore<readonly Entry[]>()
  const evictedCounts = createCounterStore()
  const claimed = new Set<Entry>()

  function add(panelId: string, entry: Entry): Entry | undefined {
    const instances = queues.get(panelId) ?? []
    const unclaimed = unclaimedOf(instances, claimed)
    const evicted = unclaimed.length >= PANEL_INSTANCES_MAX ? unclaimed[0] : undefined
    queues.set(panelId, [...instances.filter((instance) => instance !== evicted), entry])
    if (evicted !== undefined) evictedCounts.increment(panelId)
    return evicted
  }

  const { peek, claim } = createClaims(queues, evictedCounts, claimed)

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
    peek,
    has: (panelId, entry) => queues.get(panelId)?.includes(entry) ?? false,
    remove,
    all: () => queues.values().flat(),
    clear,
  }
}
