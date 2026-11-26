import type { ValueOf } from '@openmemorykit/core/shared'

export const ContractVersion = { V1: 1 } as const
export type ContractVersion = ValueOf<typeof ContractVersion>

export const NotificationTone = { Info: 'info', Success: 'success', Warning: 'warning', Error: 'error' } as const
export type NotificationTone = ValueOf<typeof NotificationTone>

export const BadgeTone = { ...NotificationTone, Neutral: 'neutral' } as const
export type BadgeTone = ValueOf<typeof BadgeTone>

export const ItemKind = {
  Action: 'action',
  Link: 'link',
  Info: 'info',
  Cycle: 'cycle',
  Toggle: 'toggle',
  Text: 'text',
  Section: 'section',
} as const
export type ItemKind = ValueOf<typeof ItemKind>

export const ActionVariant = { Primary: 'primary', Secondary: 'secondary', Danger: 'danger' } as const
export type ActionVariant = ValueOf<typeof ActionVariant>

export const PanelKind = { Menu: 'menu', Form: 'form' } as const
export type PanelKind = ValueOf<typeof PanelKind>

export const RuleKind = { Required: 'required', MinLength: 'minLength', Format: 'format' } as const
export type RuleKind = ValueOf<typeof RuleKind>

export const TextFormat = { Digits: 'digits', Hex: 'hex', Slug: 'slug', PlayerIdentifier: 'playerIdentifier' } as const
export type TextFormat = ValueOf<typeof TextFormat>

export const PromptMode = { Press: 'press', Hold: 'hold' } as const
export type PromptMode = ValueOf<typeof PromptMode>

export const IconName = {
  Plus: 'plus',
  Trash: 'trash',
  User: 'user',
  Users: 'users',
  Check: 'check',
  Close: 'close',
  Shield: 'shield',
  List: 'list',
  Settings: 'settings',
  Info: 'info',
  Warning: 'warning',
  Power: 'power',
} as const
export type IconName = ValueOf<typeof IconName>

export const FormOutcome = { Accepted: 'accepted', Rejected: 'rejected' } as const
export type FormOutcome = ValueOf<typeof FormOutcome>

export const CallStatus = { Done: 'done', Refused: 'refused' } as const
export type CallStatus = ValueOf<typeof CallStatus>

export const ContractErrorCode = {
  UnsupportedVersion: 'unsupportedVersion',
  WrongType: 'wrongType',
  Missing: 'missing',
  TooLong: 'tooLong',
  TooMany: 'tooMany',
  TooLarge: 'tooLarge',
  OutOfRange: 'outOfRange',
  UnknownValue: 'unknownValue',
  BadIdentifier: 'badIdentifier',
  DuplicateId: 'duplicateId',
  SparseList: 'sparseList',
  FunctionNotAllowed: 'functionNotAllowed',
  NotOwner: 'notOwner',
  Occupied: 'occupied',
  UnknownPanel: 'unknownPanel',
  AlreadyOpen: 'alreadyOpen',
  StackFull: 'stackFull',
  RadialFull: 'radialFull',
  QuotaExceeded: 'quotaExceeded',
  RateLimited: 'rateLimited',
  OpenBlocked: 'openBlocked',
} as const
export type ContractErrorCode = ValueOf<typeof ContractErrorCode>

export const OpenBlocker = {
  PauseMenu: 'pauseMenu',
  OtherNuiFocus: 'otherNuiFocus',
  ScreenFaded: 'screenFaded',
  VehicleMoving: 'vehicleMoving',
  NoRadialEntry: 'noRadialEntry',
  Cooldown: 'cooldown',
  Reserved: 'reserved',
} as const
export type OpenBlocker = ValueOf<typeof OpenBlocker>

export const ReplyKind = {
  ItemSelected: 'itemSelected',
  ValueChanged: 'valueChanged',
  FormSubmitted: 'formSubmitted',
  ConfirmAnswered: 'confirmAnswered',
  PanelClosed: 'panelClosed',
  RadialSelected: 'radialSelected',
  PromptCompleted: 'promptCompleted',
} as const
export type ReplyKind = ValueOf<typeof ReplyKind>

export const CloseReason = {
  Back: 'back',
  CloseAll: 'closeAll',
  ClosedByOwner: 'closedByOwner',
  RadialSelection: 'radialSelection',
  Discarded: 'discarded',
  KitStopped: 'kitStopped',
} as const
export type CloseReason = ValueOf<typeof CloseReason>
