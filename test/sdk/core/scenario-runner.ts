import * as v from 'valibot'
import { expect } from 'vitest'
import {
  KitExport,
  type ConfirmRequest,
  type FormPanel,
  type FormResult,
  type MenuPanel,
  type Notification,
  type Panel,
  type Prompt,
  type RadialEntry,
} from '@openmemorykit/ui/contract'
import type { FormHandlers, PanelHandlers, UiClient } from '@openmemorykit/ui/sdk/core'
import { setup, type FakeGateway } from './fake-gateway'

const CallName = {
  OpenMenu: 'openMenu',
  PushMenu: 'pushMenu',
  OpenForm: 'openForm',
  UpdatePanel: 'updatePanel',
  ClosePanel: 'closePanel',
  Confirm: 'confirm',
  Notify: 'notify',
  AddRadialEntry: 'addRadialEntry',
  RemoveRadialEntry: 'removeRadialEntry',
  ShowPrompt: 'showPrompt',
  HidePrompt: 'hidePrompt',
} as const
type CallName = (typeof CallName)[keyof typeof CallName]

const StepName = {
  Call: 'call',
  ExpectResult: 'expectResult',
  Reply: 'reply',
  Flush: 'flush',
  ExpectHandlers: 'expectHandlers',
  ExpectKitCalls: 'expectKitCalls',
  ExpectWarnings: 'expectWarnings',
  KitStopped: 'kitStopped',
  KitReady: 'kitReady',
  ForgedReply: 'forgedReply',
} as const

const HandlerName = { OnSelect: 'onSelect', OnChange: 'onChange', OnClose: 'onClose', OnSubmit: 'onSubmit', OnComplete: 'onComplete', Resolve: 'resolve' } as const
type HandlerName = (typeof HandlerName)[keyof typeof HandlerName]

const TargetKind = { Panel: 'panel', Radial: 'radial', Prompt: 'prompt', Confirm: 'confirm' } as const
const FORBIDDEN_KEYS: readonly string[] = ['__proto__', 'constructor', 'prototype']

interface Outcome {
  settled: boolean
  value: unknown
}

interface HandlerCall {
  readonly target: string
  readonly handler: HandlerName
  readonly args: readonly unknown[]
}

interface Cell<Value> {
  get(): Value
  set(value: Value): void
}

interface Cursor {
  take<Item>(items: readonly Item[]): readonly Item[]
}

interface World {
  readonly gateway: FakeGateway
  readonly client: UiClient
  readonly openings: Map<string, number>
  readonly handlerCalls: HandlerCall[]
  readonly lastOutcome: Cell<Outcome>
  readonly cursors: { readonly kitCalls: Cursor; readonly handlerCalls: Cursor; readonly warnings: Cursor }
}

type Runnable = (world: World) => Promise<void> | void

export interface Scenario {
  readonly name: string
  readonly kitAnswers: Readonly<Partial<Record<KitExport, unknown>>>
  readonly steps: readonly unknown[]
  readonly program: readonly Runnable[]
}

const IdentifiedSchema = v.object({ id: v.string() })
const RaisesSchema = v.strictObject({ raises: v.string() })
const ListSchema = v.array(v.unknown())
const ExpectedHandlerSchema = v.strictObject({ target: v.string(), handler: v.picklist(Object.values(HandlerName)), args: ListSchema })

const StepSchemas = {
  [StepName.Call]: v.strictObject({
    call: v.picklist(Object.values(CallName)),
    args: ListSchema,
    handlers: v.optional(v.strictObject({ onSubmit: ListSchema })),
  }),
  [StepName.ExpectResult]: v.strictObject({ expectResult: v.unknown() }),
  [StepName.Reply]: v.strictObject({ reply: v.unknown() }),
  [StepName.Flush]: v.strictObject({ flush: v.literal(true) }),
  [StepName.ExpectHandlers]: v.strictObject({ expectHandlers: v.array(ExpectedHandlerSchema) }),
  [StepName.ExpectKitCalls]: v.strictObject({ expectKitCalls: v.array(v.strictObject({ name: v.string(), args: ListSchema })) }),
  [StepName.ExpectWarnings]: v.strictObject({ expectWarnings: v.array(v.string()) }),
  [StepName.KitStopped]: v.strictObject({ kitStopped: v.literal(true) }),
  [StepName.KitReady]: v.strictObject({ kitReady: v.literal(true) }),
  [StepName.ForgedReply]: v.strictObject({ forgedReply: v.unknown() }),
}

const ScenarioSchema = v.strictObject({
  name: v.string(),
  kitAnswers: v.optional(v.record(v.picklist(Object.values(KitExport)), v.unknown())),
  steps: ListSchema,
})

function normalized(value: unknown): unknown {
  if (Array.isArray(value)) return value.length === 0 ? {} : (value as readonly unknown[]).map(normalized)
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined).map(([key, entry]) => [key, normalized(entry)]))
}

function record(world: World, target: string, handler: HandlerName, args: readonly unknown[]): void {
  world.handlerCalls.push({ target, handler, args })
}

function identifierOf(payload: unknown): string {
  return v.parse(IdentifiedSchema, payload).id
}

function panelTarget(world: World, panel: unknown): string {
  const panelId = identifierOf(panel)
  const opening = (world.openings.get(panelId) ?? 0) + 1
  world.openings.set(panelId, opening)
  return `${TargetKind.Panel}:${panelId}#${opening}`
}

function menuHandlers(world: World, target: string): PanelHandlers {
  return {
    onSelect: (itemId) => record(world, target, HandlerName.OnSelect, [itemId]),
    onChange: (itemId, value) => record(world, target, HandlerName.OnChange, [itemId, value]),
    onClose: (reason) => record(world, target, HandlerName.OnClose, [reason]),
  }
}

function formHandlers(world: World, target: string, scriptedResults: readonly unknown[]): FormHandlers {
  const remaining = [...scriptedResults]
  return {
    onSubmit: (values) => {
      record(world, target, HandlerName.OnSubmit, [values])
      const next = remaining.shift()
      if (next === undefined) return Promise.reject(new Error('onSubmit has no scripted result left'))
      return v.is(RaisesSchema, next) ? Promise.reject(new Error(next.raises)) : Promise.resolve(next as FormResult)
    },
    onClose: (reason) => record(world, target, HandlerName.OnClose, [reason]),
  }
}

function radialHandler(world: World, entry: unknown): (childId: string | undefined) => void {
  const target = `${TargetKind.Radial}:${identifierOf(entry)}`
  return (childId) => record(world, target, HandlerName.OnSelect, childId === undefined ? [] : [childId])
}

function done(value: unknown): Outcome {
  return { settled: true, value }
}

function pendingConfirm(world: World, request: unknown): Outcome {
  const outcome: Outcome = { settled: false, value: undefined }
  const target = `${TargetKind.Confirm}:${identifierOf(request)}`
  void world.client.confirm(request as ConfirmRequest).then((confirmed) => {
    outcome.settled = true
    outcome.value = confirmed
    record(world, target, HandlerName.Resolve, [confirmed])
  })
  return outcome
}

type CallRunner = (world: World, args: readonly unknown[], scriptedResults: readonly unknown[]) => Outcome

const CALLS: Readonly<Record<CallName, CallRunner>> = {
  [CallName.OpenMenu]: (world, [panel]) => done(world.client.openMenu(panel as MenuPanel, menuHandlers(world, panelTarget(world, panel)))),
  [CallName.PushMenu]: (world, [panel, parentId]) =>
    done(world.client.pushMenu(panel as MenuPanel, parentId as string, menuHandlers(world, panelTarget(world, panel)))),
  [CallName.OpenForm]: (world, [panel], scriptedResults) =>
    done(world.client.openForm(panel as FormPanel, formHandlers(world, panelTarget(world, panel), scriptedResults))),
  [CallName.UpdatePanel]: (world, [panel]) => done(world.client.updatePanel(panel as Panel)),
  [CallName.ClosePanel]: (world, [panelId]) => done(world.client.closePanel(panelId as string)),
  [CallName.Confirm]: (world, [request]) => pendingConfirm(world, request),
  [CallName.Notify]: (world, [notification]) => done(world.client.notify(notification as Notification)),
  [CallName.AddRadialEntry]: (world, [entry]) => done(world.client.addRadialEntry(entry as RadialEntry, radialHandler(world, entry))),
  [CallName.RemoveRadialEntry]: (world, [entryId]) => done(world.client.removeRadialEntry(entryId as string)),
  [CallName.ShowPrompt]: (world, [prompt]) =>
    done(world.client.showPrompt(prompt as Prompt, () => record(world, `${TargetKind.Prompt}:${identifierOf(prompt)}`, HandlerName.OnComplete, []))),
  [CallName.HidePrompt]: (world, [promptId]) => done(world.client.hidePrompt(promptId as string)),
}

async function flush(world: World): Promise<void> {
  do {
    world.gateway.flushDeferred()
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
  } while (world.gateway.pendingTasks() > 0)
}

function createCell<Value>(initial: Value): Cell<Value> {
  let current = initial
  return {
    get: () => current,
    set: (value) => {
      current = value
    },
  }
}

function createCursor(): Cursor {
  let seen = 0
  return {
    take: (items) => {
      const fresh = items.slice(seen)
      seen = items.length
      return fresh
    },
  }
}

type StepRun<Schema extends v.GenericSchema> = (world: World, step: v.InferOutput<Schema>) => Promise<void> | void

const STEP_RUNS: { readonly [Name in keyof typeof StepSchemas]: StepRun<(typeof StepSchemas)[Name]> } = {
  [StepName.Call]: (world, step) => world.lastOutcome.set(CALLS[step.call](world, step.args, step.handlers?.onSubmit ?? [])),
  [StepName.ExpectResult]: (world, step) => {
    const { settled, value } = world.lastOutcome.get()
    expect(settled, 'the result is still pending: flush first').toBe(true)
    expect(normalized(value)).toEqual(normalized(step.expectResult))
  },
  [StepName.Reply]: (world, step) => world.gateway.emitReply(step.reply),
  [StepName.Flush]: flush,
  [StepName.ExpectHandlers]: (world, step) => {
    expect(normalized(world.cursors.handlerCalls.take(world.handlerCalls))).toEqual(normalized(step.expectHandlers))
  },
  [StepName.ExpectKitCalls]: (world, step) => {
    const actual = world.cursors.kitCalls.take(world.gateway.calls).map(({ name, args }) => ({ name, args }))
    expect(normalized(actual)).toEqual(normalized(step.expectKitCalls))
  },
  [StepName.ExpectWarnings]: (world, step) => {
    expect(world.cursors.warnings.take(world.gateway.warnings).map((warning) => warning.kind)).toEqual(step.expectWarnings)
  },
  [StepName.KitStopped]: (world) => world.gateway.emitStopped(),
  [StepName.KitReady]: (world) => world.gateway.emitReady(),
  [StepName.ForgedReply]: () => undefined,
}

function compileStep(raw: unknown): Runnable {
  const name = Object.values(StepName).find((candidate) => typeof raw === 'object' && raw !== null && candidate in raw)
  if (name === undefined) throw new Error(`unknown step: ${JSON.stringify(raw)}`)
  const step = v.parse(StepSchemas[name], raw)
  return (world) => (STEP_RUNS[name] as StepRun<v.GenericSchema>)(world, step)
}

function rejectReservedKey(key: string, value: unknown): unknown {
  if (FORBIDDEN_KEYS.includes(key)) throw new Error(`reserved key in a scenario: ${key}`)
  return value
}

export function parseScenario(text: string): Scenario {
  const json: unknown = JSON.parse(text, rejectReservedKey)
  const { name, kitAnswers, steps } = v.parse(ScenarioSchema, json)
  return { name, kitAnswers: kitAnswers ?? {}, steps, program: steps.map(compileStep) }
}

export async function runScenario(scenario: Scenario): Promise<void> {
  const { gateway, client } = setup()
  const answers = Object.entries(scenario.kitAnswers) as readonly (readonly [KitExport, unknown])[]
  answers.forEach(([name, answer]) => gateway.answerWith(name, () => answer))
  const world: World = {
    gateway,
    client,
    openings: new Map(),
    handlerCalls: [],
    lastOutcome: createCell(done(undefined)),
    cursors: { kitCalls: createCursor(), handlerCalls: createCursor(), warnings: createCursor() },
  }
  for (const run of scenario.program) await run(world)
}
