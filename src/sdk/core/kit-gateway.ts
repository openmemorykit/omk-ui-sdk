import type { ValueOf } from '@openmemorykit/core/shared'
import type { CloseReason, FieldValue, FormResult, KitExport } from '../../contract'

export const SdkWarningKind = {
  InvalidReply: 'invalidReply',
  UnknownTarget: 'unknownTarget',
  SubmitFailed: 'submitFailed',
  CallRefused: 'callRefused',
  InvalidCallResult: 'invalidCallResult',
} as const
export type SdkWarningKind = ValueOf<typeof SdkWarningKind>

export const KitQuery = { Version: 'version' } as const
export type KitQuery = ValueOf<typeof KitQuery>

export interface SdkWarning {
  readonly kind: SdkWarningKind
  readonly detail: string
}

export interface KitGateway {
  call(name: KitExport | KitQuery, args: readonly unknown[]): unknown
  onReply(listener: (reply: unknown) => void): void
  onKitReady(listener: () => void): void
  onKitStopped(listener: () => void): void
  defer(task: () => void): void
  warn(warning: SdkWarning): void
}

export interface PanelHandlers {
  readonly onSelect?: (itemId: string) => void
  readonly onChange?: (itemId: string, value: FieldValue) => void
  readonly onClose?: (reason: CloseReason) => void
}

export interface FormHandlers {
  readonly onSubmit: (values: Readonly<Record<string, FieldValue>>) => Promise<FormResult>
  readonly onClose?: (reason: CloseReason) => void
}
