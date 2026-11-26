import {
  CloseReason,
  FormOutcome,
  FormResultSchema,
  KitExport,
  ReplyKind,
  type FieldValue,
  type FormResult,
  type Reply,
} from '../../contract'
import { validateContract, ValidationStatus } from '../../validation'
import type { HandlerTable, PanelEntry } from './handler-table'
import { ClaimKind } from './panel-instances'
import { isDone, type KitCaller } from './kit-caller'
import { SdkWarningKind, type KitGateway } from './kit-gateway'

type Values = Readonly<Record<string, FieldValue>>

const REJECTED_WITHOUT_DETAIL: FormResult = { outcome: FormOutcome.Rejected }

export type QueuedReply = Exclude<Reply, { readonly kind: typeof ReplyKind.ConfirmAnswered | typeof ReplyKind.PanelClosed }>
export interface QueueItem {
  readonly reply: QueuedReply
  readonly target: PanelEntry | undefined
}
export type ReplyDispatcher = (item: QueueItem) => void

type Submitter = (entry: PanelEntry, panelId: string, submissionId: number, values: Values) => Promise<void>

function createSubmitter(gateway: KitGateway, table: HandlerTable, caller: KitCaller): Submitter {
  async function settledResult(entry: PanelEntry, panelId: string, values: Values): Promise<FormResult> {
    const failed = (): FormResult => {
      gateway.warn({ kind: SdkWarningKind.SubmitFailed, detail: panelId })
      return REJECTED_WITHOUT_DETAIL
    }
    try {
      const checked = validateContract(FormResultSchema, await entry.onSubmit?.(values))
      return checked.status === ValidationStatus.Accepted ? checked.value : failed()
    } catch {
      return failed()
    }
  }

  return async (entry, panelId, submissionId, values) => {
    const result = await settledResult(entry, panelId, values)
    if (!table.hasPanel(panelId, entry)) return
    if (!isDone(caller(KitExport.ResolveForm, [panelId, submissionId, result]))) gateway.warn({ kind: SdkWarningKind.CallRefused, detail: KitExport.ResolveForm })
  }
}

type PanelUse = (entry: PanelEntry) => void

function createPanelActions(table: HandlerTable, submit: Submitter, unknownTarget: (kind: string, id: string) => void): (item: QueueItem, panelId: string, use: PanelUse) => void {
  return ({ reply, target }, panelId, use) => {
    if (target !== undefined && table.hasPanel(panelId, target)) use(target)
    else unknownTarget(reply.kind, panelId)
  }
}

export function createReplyDispatcher(gateway: KitGateway, table: HandlerTable, caller: KitCaller): ReplyDispatcher {
  const unknownTarget = (kind: string, id: string): void => gateway.warn({ kind: SdkWarningKind.UnknownTarget, detail: `${kind}:${id}` })
  const submit = createSubmitter(gateway, table, caller)
  const withTarget = createPanelActions(table, submit, unknownTarget)

  return (item) => {
    const { reply } = item
    switch (reply.kind) {
      case ReplyKind.ItemSelected:
        return withTarget(item, reply.panelId, (entry) => entry.onSelect?.(reply.itemId))
      case ReplyKind.ValueChanged:
        return withTarget(item, reply.panelId, (entry) => entry.onChange?.(reply.itemId, reply.value))
      case ReplyKind.FormSubmitted:
        return withTarget(item, reply.panelId, (entry) => {
          if (entry.onSubmit === undefined) unknownTarget(reply.kind, reply.panelId)
          else void submit(entry, reply.panelId, reply.submissionId, reply.values)
        })
      case ReplyKind.RadialSelected: {
        const registration = table.radial(reply.entryId)
        return registration === undefined ? unknownTarget(reply.kind, reply.entryId) : registration.onSelect(reply.childId)
      }
      case ReplyKind.PromptCompleted: {
        const onComplete = table.takePrompt(reply.promptId)
        return onComplete === undefined ? unknownTarget(reply.kind, reply.promptId) : onComplete()
      }
    }
  }
}

export function bindOnReception(gateway: KitGateway, table: HandlerTable, reply: QueuedReply): QueueItem | undefined {
  if (reply.kind !== ReplyKind.ItemSelected && reply.kind !== ReplyKind.ValueChanged && reply.kind !== ReplyKind.FormSubmitted) return { reply, target: undefined }
  const found = table.peekPanel(reply.panelId)
  if (found.kind !== ClaimKind.Evicted) return { reply, target: found.kind === ClaimKind.Claimed ? found.entry : undefined }
  gateway.warn({ kind: SdkWarningKind.UnknownTarget, detail: `${reply.kind}:${reply.panelId}` })
  return undefined
}

export function closeOnReception(gateway: KitGateway, table: HandlerTable, panelId: string, reason: CloseReason): void {
  const claim = table.claimPanel(panelId)
  if (claim.kind === ClaimKind.Evicted) return
  if (claim.kind === ClaimKind.Missing) {
    gateway.warn({ kind: SdkWarningKind.UnknownTarget, detail: `${ReplyKind.PanelClosed}:${panelId}` })
    return
  }
  const { entry } = claim
  gateway.defer(() => {
    if (!table.hasPanel(panelId, entry)) return
    try {
      entry.onClose?.(reason)
    } finally {
      table.removePanel(panelId, entry)
    }
  })
}
