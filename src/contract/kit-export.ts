import type { ValueOf } from '@openmemorykit/core/shared'

export const KitExport = {
  OpenPanel: 'openPanel',
  PushPanel: 'pushPanel',
  UpdatePanel: 'updatePanel',
  ClosePanel: 'closePanel',
  ResolveForm: 'resolveForm',
  Confirm: 'confirm',
  Notify: 'notify',
  AddRadialEntry: 'addRadialEntry',
  RemoveRadialEntry: 'removeRadialEntry',
  ShowPrompt: 'showPrompt',
  HidePrompt: 'hidePrompt',
} as const
export type KitExport = ValueOf<typeof KitExport>
