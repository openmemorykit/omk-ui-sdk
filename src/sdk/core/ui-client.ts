import type {
  CallResult,
  ConfirmRequest,
  ContractVersion,
  FormPanel,
  MenuPanel,
  Notification,
  Panel,
  Prompt,
  RadialEntry,
} from '../../contract'
import type { FormHandlers, PanelHandlers } from './kit-gateway'

export interface KitVersion {
  readonly kit: string
  readonly contract: readonly ContractVersion[]
}

export interface UiClient {
  openMenu(panel: MenuPanel, handlers: PanelHandlers): CallResult
  pushMenu(panel: MenuPanel, parentId: string, handlers: PanelHandlers): CallResult
  openForm(panel: FormPanel, handlers: FormHandlers): CallResult
  updatePanel(panel: Panel): CallResult
  closePanel(panelId: string): CallResult
  confirm(request: ConfirmRequest): Promise<boolean>
  notify(notification: Notification): CallResult
  addRadialEntry(entry: RadialEntry, onSelect: (childId: string | undefined) => void): CallResult
  removeRadialEntry(entryId: string): CallResult
  showPrompt(prompt: Prompt, onComplete: () => void): CallResult
  hidePrompt(promptId: string): CallResult
  version(): KitVersion | null
}
