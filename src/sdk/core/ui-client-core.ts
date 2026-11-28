import * as v from 'valibot'
import {
  CallStatus,
  CloseReason,
  ConfirmRequestSchema,
  FormPanelSchema,
  IdentifierSchema,
  KitExport,
  MenuPanelSchema,
  NotificationSchema,
  PanelSchema,
  PromptSchema,
  RadialEntrySchema,
  ReplyKind,
  ReplySchema,
  refusedCall,
  type CallResult,
} from '../../contract'
import { validateContract, ValidationStatus } from '../../validation'
import { createHandlerTable, type HandlerTable, type PanelEntry } from './handler-table'
import { createKitCaller, describeErrors, isDone, type KitCaller } from './kit-caller'
import { KitQuery, SdkWarningKind, type KitGateway } from './kit-gateway'
import { bindOnReception, closeOnReception, createReplyDispatcher, type QueueItem, type QueuedReply } from './reply-dispatch'
import { createReplyQueue, type ReplyQueue } from './reply-queue'
import type { KitVersion, UiClient } from './ui-client'

const QUEUE_FULL_DETAIL = 'queueFull'
const PANEL_INSTANCES_DETAIL = 'panelInstances'
const PANEL_ID_ARGUMENT = 'panelId'
const PARENT_ID_ARGUMENT = 'parentId'
const ENTRY_ID_ARGUMENT = 'entryId'
const PROMPT_ID_ARGUMENT = 'promptId'

const ContractVersionListSchema = v.array(v.number())
const SingleContractVersionOfKit030Schema = v.pipe(v.number(), v.transform((version) => [version]))
const KitVersionSchema = v.object({ kit: v.string(), contract: v.union([ContractVersionListSchema, SingleContractVersionOfKit030Schema]) })

function checked<Schema extends v.GenericSchema>(schema: Schema, payload: unknown, send: (value: v.InferOutput<Schema>) => CallResult): CallResult {
  const result = validateContract(schema, payload)
  return result.status === ValidationStatus.Accepted ? send(result.value) : refusedCall(result.errors)
}

function checkedId(argument: string, payload: unknown, send: (identifier: string) => CallResult): CallResult {
  const result = validateContract(IdentifierSchema, payload)
  if (result.status === ValidationStatus.Accepted) return send(result.value)
  return refusedCall(result.errors.map((error) => ({ ...error, path: argument })))
}

function onDone(result: CallResult, register: () => void): CallResult {
  if (isDone(result)) register()
  return result
}

function settleConfirm(gateway: KitGateway, table: HandlerTable, confirmId: string, confirmed: boolean): void {
  const settle = table.takeConfirm(confirmId)
  if (settle === undefined) gateway.warn({ kind: SdkWarningKind.UnknownTarget, detail: `${ReplyKind.ConfirmAnswered}:${confirmId}` })
  else gateway.defer(() => settle(confirmed))
}

function registerInstance(gateway: KitGateway, table: HandlerTable, panelId: string, entry: PanelEntry): void {
  const evicted = table.addPanel(panelId, entry)
  if (evicted === undefined) return
  gateway.warn({ kind: SdkWarningKind.UnknownTarget, detail: `${PANEL_INSTANCES_DETAIL}:${panelId}` })
  gateway.defer(() => evicted.onClose?.(CloseReason.ClosedByOwner))
}

function enqueue(gateway: KitGateway, table: HandlerTable, queue: ReplyQueue<QueueItem>, reply: QueuedReply): void {
  const item = bindOnReception(gateway, table, reply)
  if (item !== undefined && !queue.push(item)) gateway.warn({ kind: SdkWarningKind.InvalidReply, detail: QUEUE_FULL_DETAIL })
}

function connectKit(gateway: KitGateway, table: HandlerTable, caller: KitCaller): void {
  const queue = createReplyQueue((task) => gateway.defer(task), createReplyDispatcher(gateway, table, caller))
  gateway.onReply((raw) => {
    const result = validateContract(ReplySchema, raw)
    if (result.status !== ValidationStatus.Accepted) gateway.warn({ kind: SdkWarningKind.InvalidReply, detail: describeErrors(result.errors) })
    else if (result.value.kind === ReplyKind.ConfirmAnswered) settleConfirm(gateway, table, result.value.confirmId, result.value.confirmed)
    else if (result.value.kind === ReplyKind.PanelClosed) closeOnReception(gateway, table, result.value.panelId, result.value.reason)
    else enqueue(gateway, table, queue, result.value)
  })
  gateway.onKitStopped(() => {
    queue.clear()
    table.reset().forEach((close) => gateway.defer(() => close(CloseReason.KitStopped)))
  })
  gateway.onKitReady(() => {
    table.radialEntries().forEach(({ entry }) => {
      if (!isDone(caller(KitExport.AddRadialEntry, [entry]))) gateway.warn({ kind: SdkWarningKind.CallRefused, detail: KitExport.AddRadialEntry })
    })
  })
}

function readKitVersion(gateway: KitGateway): KitVersion | null {
  const unreadable = (): null => {
    gateway.warn({ kind: SdkWarningKind.InvalidCallResult, detail: KitQuery.Version })
    return null
  }
  let answer: unknown
  try {
    answer = gateway.call(KitQuery.Version, [])
  } catch {
    return unreadable()
  }
  const result = validateContract(KitVersionSchema, answer)
  return result.status === ValidationStatus.Accepted ? result.value : unreadable()
}

export function createUiClientCore(gateway: KitGateway): UiClient {
  const table = createHandlerTable()
  const caller: KitCaller = createKitCaller(gateway)
  connectKit(gateway, table, caller)
  const registerPanel = (panelId: string, entry: PanelEntry): void => registerInstance(gateway, table, panelId, entry)

  return {
    openMenu: (panel, handlers) =>
      checked(MenuPanelSchema, panel, (value) => onDone(caller(KitExport.OpenPanel, [value]), () => registerPanel(value.id, { ...handlers }))),
    pushMenu: (panel, parentId, handlers) =>
      checkedId(PARENT_ID_ARGUMENT, parentId, (parent) =>
        checked(MenuPanelSchema, panel, (value) => onDone(caller(KitExport.PushPanel, [value, parent]), () => registerPanel(value.id, { ...handlers }))),
      ),
    openForm: (panel, handlers) =>
      checked(FormPanelSchema, panel, (value) => onDone(caller(KitExport.OpenPanel, [value]), () => registerPanel(value.id, { ...handlers }))),
    updatePanel: (panel) => checked(PanelSchema, panel, (value) => caller(KitExport.UpdatePanel, [value])),
    closePanel: (panelId) => checkedId(PANEL_ID_ARGUMENT, panelId, (identifier) => caller(KitExport.ClosePanel, [identifier])),
    confirm: (request) =>
      new Promise<boolean>((resolve) => {
        const result = checked(ConfirmRequestSchema, request, (value) =>
          onDone(caller(KitExport.Confirm, [value]), () => table.addConfirm(value.id, resolve)),
        )
        if (result.status !== CallStatus.Refused) return
        gateway.warn({ kind: SdkWarningKind.CallRefused, detail: describeErrors(result.errors) })
        resolve(false)
      }),
    notify: (notification) => checked(NotificationSchema, notification, (value) => caller(KitExport.Notify, [value])),
    addRadialEntry: (entry, onSelect) =>
      checked(RadialEntrySchema, entry, (value) => onDone(caller(KitExport.AddRadialEntry, [value]), () => table.addRadial({ entry: value, onSelect }))),
    removeRadialEntry: (entryId) =>
      checkedId(ENTRY_ID_ARGUMENT, entryId, (identifier) => onDone(caller(KitExport.RemoveRadialEntry, [identifier]), () => table.removeRadial(identifier))),
    showPrompt: (prompt, onComplete) =>
      checked(PromptSchema, prompt, (value) => onDone(caller(KitExport.ShowPrompt, [value]), () => table.addPrompt(value.id, onComplete))),
    hidePrompt: (promptId) =>
      checkedId(PROMPT_ID_ARGUMENT, promptId, (identifier) => onDone(caller(KitExport.HidePrompt, [identifier]), () => table.removePrompt(identifier))),
    version: () => readKitVersion(gateway),
  }
}
