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
export type ReplyDispatcher = (reply: QueuedReply) => void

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
    if (table.panel(panelId) !== entry) return
    if (!isDone(caller(KitExport.ResolveForm, [panelId, submissionId, result]))) gateway.warn({ kind: SdkWarningKind.CallRefused, detail: KitExport.ResolveForm })
  }
}

interface PanelActions {
  readonly withPanel: (kind: string, panelId: string, use: (entry: PanelEntry) => void) => void
  readonly submitted: (panelId: string, submissionId: number, values: Values) => void
}

function createPanelActions(table: HandlerTable, submit: Submitter, unknownTarget: (kind: string, id: string) => void): PanelActions {
  function withPanel(kind: string, panelId: string, use: (entry: PanelEntry) => void): void {
    const entry = table.panel(panelId)
    if (entry === undefined) unknownTarget(kind, panelId)
    else use(entry)
  }

  return {
    withPanel,
    submitted: (panelId, submissionId, values) =>
      withPanel(ReplyKind.FormSubmitted, panelId, (entry) => {
        if (entry.onSubmit === undefined) unknownTarget(ReplyKind.FormSubmitted, panelId)
        else void submit(entry, panelId, submissionId, values)
      }),
  }
}

export function createReplyDispatcher(gateway: KitGateway, table: HandlerTable, caller: KitCaller): ReplyDispatcher {
  const unknownTarget = (kind: string, id: string): void => gateway.warn({ kind: SdkWarningKind.UnknownTarget, detail: `${kind}:${id}` })
  const { withPanel, submitted } = createPanelActions(table, createSubmitter(gateway, table, caller), unknownTarget)

  return (reply) => {
    switch (reply.kind) {
      case ReplyKind.ItemSelected:
        return withPanel(reply.kind, reply.panelId, (entry) => entry.onSelect?.(reply.itemId))
      case ReplyKind.ValueChanged:
        return withPanel(reply.kind, reply.panelId, (entry) => entry.onChange?.(reply.itemId, reply.value))
      case ReplyKind.FormSubmitted:
        return submitted(reply.panelId, reply.submissionId, reply.values)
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
