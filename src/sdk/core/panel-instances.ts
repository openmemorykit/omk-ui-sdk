import { createKeyedStore } from './keyed-store'

export const PANEL_INSTANCES_MAX = 8

export interface PanelInstances<Entry> {
  add(panelId: string, entry: Entry): boolean
  oldest(panelId: string): Entry | undefined
  remove(panelId: string, entry: Entry): void
  all(): readonly Entry[]
  clear(): void
}

export function createPanelInstances<Entry>(): PanelInstances<Entry> {
  const queues = createKeyedStore<readonly Entry[]>()
  return {
    add: (panelId, entry) => {
      const instances = queues.get(panelId) ?? []
      const evicting = instances.length >= PANEL_INSTANCES_MAX
      queues.set(panelId, [...(evicting ? instances.slice(1) : instances), entry])
      return evicting
    },
    oldest: (panelId) => queues.get(panelId)?.[0],
    remove: (panelId, entry) => {
      const remaining = (queues.get(panelId) ?? []).filter((instance) => instance !== entry)
      if (remaining.length === 0) queues.delete(panelId)
      else queues.set(panelId, remaining)
    },
    all: () => queues.values().flat(),
    clear: () => queues.clear(),
  }
}
