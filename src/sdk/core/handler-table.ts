import type { CloseReason, RadialEntry } from '../../contract'
import { createKeyedStore } from './keyed-store'
import { createPanelInstances, type Claim } from './panel-instances'
import type { FormHandlers, PanelHandlers } from './kit-gateway'

export interface PanelEntry extends PanelHandlers {
  readonly onSubmit?: FormHandlers['onSubmit']
}

export interface RadialRegistration {
  readonly entry: RadialEntry
  readonly onSelect: (childId: string | undefined) => void
}

export interface HandlerTable {
  addPanel(panelId: string, entry: PanelEntry): PanelEntry | undefined
  claimPanel(panelId: string): Claim<PanelEntry>
  peekPanel(panelId: string): Claim<PanelEntry>
  hasPanel(panelId: string, entry: PanelEntry): boolean
  panel(panelId: string): PanelEntry | undefined
  removePanel(panelId: string, entry: PanelEntry): void
  addConfirm(confirmId: string, settle: (confirmed: boolean) => void): void
  takeConfirm(confirmId: string): ((confirmed: boolean) => void) | undefined
  addPrompt(promptId: string, onComplete: () => void): void
  takePrompt(promptId: string): (() => void) | undefined
  removePrompt(promptId: string): void
  addRadial(registration: RadialRegistration): void
  radial(entryId: string): RadialRegistration | undefined
  removeRadial(entryId: string): void
  radialEntries(): readonly RadialRegistration[]
  reset(): readonly ((reason: CloseReason) => void)[]
}

export function createHandlerTable(): HandlerTable {
  const panels = createPanelInstances<PanelEntry>()
  const confirms = createKeyedStore<(confirmed: boolean) => void>()
  const prompts = createKeyedStore<() => void>()
  const radials = createKeyedStore<RadialRegistration>()

  return {
    addPanel: (panelId, entry) => panels.add(panelId, entry),
    claimPanel: (panelId) => panels.claim(panelId),
    peekPanel: (panelId) => panels.peek(panelId),
    hasPanel: (panelId, entry) => panels.has(panelId, entry),
    panel: (panelId) => panels.oldest(panelId),
    removePanel: (panelId, entry) => panels.remove(panelId, entry),
    addConfirm: (confirmId, settle) => {
      confirms.take(confirmId)?.(false)
      confirms.set(confirmId, settle)
    },
    takeConfirm: (confirmId) => confirms.take(confirmId),
    addPrompt: (promptId, onComplete) => prompts.set(promptId, onComplete),
    takePrompt: (promptId) => prompts.take(promptId),
    removePrompt: (promptId) => prompts.delete(promptId),
    addRadial: (registration) => {
      radials.delete(registration.entry.id)
      radials.set(registration.entry.id, registration)
    },
    radial: (entryId) => radials.get(entryId),
    removeRadial: (entryId) => radials.delete(entryId),
    radialEntries: () => radials.values(),
    reset: () => {
      const settlers = confirms.values()
      confirms.clear()
      settlers.forEach((settle) => settle(false))
      const closers = panels.all().map((entry) => entry.onClose).filter((close) => close !== undefined)
      panels.clear()
      prompts.clear()
      return closers
    },
  }
}
