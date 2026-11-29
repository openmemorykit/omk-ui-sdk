import { describe, expect, it } from 'vitest'
import { CallStatus, CloseReason, ContractVersion, FormOutcome, KitExport, PromptMode, ReplyKind, type FormResult } from '@openmemorykit/ui/contract'
import { SdkWarningKind } from '@openmemorykit/ui/sdk/core'
import { createFakeGateway, setup, type RecordedCall, formPanel, menuPanel, radialEntry } from './fake-gateway'

const THIRD_SUBMISSION = 3
const SEVENTH_SUBMISSION = 7
const SUBMISSION_ID = 42
const THREE_REPLIES = 3
const TWO_COMPLETIONS = 2
const REJECTED_WITHOUT_DETAIL = { outcome: FormOutcome.Rejected }

describe('deferred delivery', () => {
  it('runs no handler during the reply call, then in arrival order after the flush', () => {
    const { gateway, client } = setup()
    const trace: string[] = []
    client.openMenu(menuPanel(), { onSelect: (itemId) => trace.push(`select:${itemId}`), onChange: (itemId, value) => trace.push(`change:${itemId}:${String(value)}`) })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'main', itemId: 'first' })
    gateway.emitReply({ kind: ReplyKind.ValueChanged, panelId: 'main', itemId: 'second', value: true })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'main', itemId: 'third' })
    expect(trace).toEqual([])
    expect(gateway.pendingTasks()).toBe(THREE_REPLIES)
    gateway.flushDeferred()
    expect(trace).toEqual(['select:first', 'change:second:true', 'select:third'])
  })

  it('defers even a reply that will only produce a warning', () => {
    const { gateway } = setup()
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'ghost', itemId: 'x' })
    expect(gateway.warnings).toEqual([])
    gateway.flushDeferred()
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.UnknownTarget])
  })
})

describe('distribution', () => {
  it('routes each reply kind to its own handler', () => {
    const { gateway, client } = setup()
    const trace: string[] = []
    client.openMenu(menuPanel('a'), { onSelect: (itemId) => trace.push(`a.select:${itemId}`) })
    client.openMenu(menuPanel('b'), { onSelect: (itemId) => trace.push(`b.select:${itemId}`), onClose: (reason) => trace.push(`b.close:${reason}`) })
    client.addRadialEntry(radialEntry(), (childId) => trace.push(`radial:${String(childId)}`))
    client.showPrompt({ version: ContractVersion.V1, id: 'press', label: 'Press', mode: PromptMode.Press }, () => trace.push('prompt'))
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'b', itemId: 'x' })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'a', itemId: 'y' })
    gateway.emitReply({ kind: ReplyKind.RadialSelected, entryId: 'tools', childId: 'sub' })
    gateway.emitReply({ kind: ReplyKind.PromptCompleted, promptId: 'press' })
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'b', reason: CloseReason.Back })
    gateway.flushDeferred()
    expect(trace).toEqual(['b.select:x', 'a.select:y', 'radial:sub', 'prompt', `b.close:${CloseReason.Back}`])
  })

  it('removes the handlers after the close, and warns for later replies', () => {
    const { gateway, client } = setup()
    const closed: string[] = []
    client.openMenu(menuPanel(), { onClose: (reason) => closed.push(reason), onSelect: () => closed.push('late') })
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'main', reason: CloseReason.ClosedByOwner })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'main', itemId: 'x' })
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'main', reason: CloseReason.Back })
    gateway.flushDeferred()
    expect(closed).toEqual([CloseReason.ClosedByOwner])
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.UnknownTarget, SdkWarningKind.UnknownTarget])
  })

  it('removes the handlers even when onClose throws, and keeps delivering', () => {
    const { gateway, client } = setup()
    const selected: string[] = []
    client.openMenu(menuPanel('a'), {
      onClose: () => {
        throw new Error('handler failure')
      },
    })
    client.openMenu(menuPanel('b'), { onSelect: (itemId) => selected.push(itemId) })
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'a', reason: CloseReason.Back })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'b', itemId: 'x' })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'a', itemId: 'y' })
    expect(() => gateway.flushDeferred()).toThrow('handler failure')
    gateway.flushDeferred()
    expect(selected).toEqual(['x'])
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.UnknownTarget])
  })

  it('keeps the new handlers when onClose reopens the same panel', () => {
    const { gateway, client } = setup()
    const selected: string[] = []
    const reopen = (): void => void client.openMenu(menuPanel(), { onSelect: (itemId) => selected.push(itemId) })
    client.openMenu(menuPanel(), { onClose: reopen })
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'main', reason: CloseReason.Back })
    gateway.flushDeferred()
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'main', itemId: 'x' })
    gateway.flushDeferred()
    expect(selected).toEqual(['x'])
  })

  it('delivers every prompt completion while the prompt is shown, and none after hidePrompt', () => {
    const { gateway, client } = setup()
    let completed = 0
    const prompt = { version: ContractVersion.V1, id: 'press', label: 'Press', mode: PromptMode.Press }
    client.showPrompt(prompt, () => (completed += 1))
    gateway.emitReply({ kind: ReplyKind.PromptCompleted, promptId: 'press' })
    gateway.emitReply({ kind: ReplyKind.PromptCompleted, promptId: 'press' })
    gateway.flushDeferred()
    expect(completed).toBe(TWO_COMPLETIONS)
    client.hidePrompt('press')
    gateway.emitReply({ kind: ReplyKind.PromptCompleted, promptId: 'press' })
    gateway.flushDeferred()
    expect(completed).toBe(TWO_COMPLETIONS)
  })

  it('replaces the handler of a prompt shown again with the same id, keeping only the newest', () => {
    const { gateway, client } = setup()
    const completions: string[] = []
    const prompt = { version: ContractVersion.V1, id: 'press', label: 'Press', mode: PromptMode.Press }
    client.showPrompt(prompt, () => completions.push('first'))
    client.showPrompt(prompt, () => completions.push('second'))
    gateway.emitReply({ kind: ReplyKind.PromptCompleted, promptId: 'press' })
    gateway.flushDeferred()
    expect(completions).toEqual(['second'])
  })

  it('keeps panel handlers when closePanel is acknowledged, until PanelClosed', () => {
    const { gateway, client } = setup()
    const closed: string[] = []
    client.openMenu(menuPanel(), { onClose: (reason) => closed.push(reason) })
    expect(client.closePanel('main').status).toBe(CallStatus.Done)
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'main', reason: CloseReason.ClosedByOwner })
    gateway.flushDeferred()
    expect(closed).toEqual([CloseReason.ClosedByOwner])
  })

  it('gives handlers a clean value for a child selected or absent, never null', () => {
    const { gateway, client } = setup()
    const children: unknown[] = []
    client.addRadialEntry(radialEntry(), (childId) => children.push(childId))
    gateway.emitReply({ kind: ReplyKind.RadialSelected, entryId: 'tools' })
    gateway.emitReply({ kind: ReplyKind.RadialSelected, entryId: 'tools', childId: null })
    gateway.emitReply({ kind: ReplyKind.RadialSelected, entryId: 'tools', childId: 'sub' })
    gateway.flushDeferred()
    expect(children).toEqual([undefined, undefined, 'sub'])
    expect(children.includes(null)).toBe(false)
    expect(gateway.warnings).toEqual([])
  })

  it('warns for a radial selection of an unknown entry', () => {
    const { gateway } = setup()
    gateway.emitReply({ kind: ReplyKind.RadialSelected, entryId: 'ghost' })
    gateway.flushDeferred()
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.UnknownTarget])
  })

  it('refuses prototype names before any lookup', () => {
    const { gateway } = setup()
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'constructor', itemId: 'x' })
    gateway.emitReply({ kind: ReplyKind.PromptCompleted, promptId: 'toString' })
    gateway.flushDeferred()
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.InvalidReply, SdkWarningKind.InvalidReply])
  })
})

describe('forms', () => {
  const submitted = (submissionId: number): Record<string, unknown> => ({ kind: ReplyKind.FormSubmitted, panelId: 'add', submissionId, values: { name: 'Ada', agree: true } })
  const resolveCalls = (gateway: ReturnType<typeof createFakeGateway>): readonly RecordedCall[] => gateway.calls.filter((call) => call.name === KitExport.ResolveForm)

  it('passes the values to onSubmit and the result to resolveForm with the submission id', async () => {
    const { gateway, client } = setup()
    const received: unknown[] = []
    const accepted: FormResult = { outcome: FormOutcome.Accepted, keepOpen: true }
    client.openForm(formPanel(), {
      onSubmit: (values) => {
        received.push(values)
        return Promise.resolve(accepted)
      },
    })
    gateway.emitReply(submitted(SUBMISSION_ID))
    gateway.flushDeferred()
    await Promise.resolve()
    await Promise.resolve()
    expect(received).toEqual([{ name: 'Ada', agree: true }])
    expect(resolveCalls(gateway)).toEqual([{ name: KitExport.ResolveForm, args: ['add', SUBMISSION_ID, accepted] }])
  })

  it.each([
    ['a rejected promise', () => Promise.reject(new Error('secret detail'))],
    ['a synchronous throw', () => {
      throw new Error('secret detail')
    }],
    ['an invalid result', () => Promise.resolve({ outcome: 'later' })],
  ])('turns %s into a bare Rejected and a SubmitFailed warning', async (_label, onSubmit) => {
    const { gateway, client } = setup()
    client.openForm(formPanel(), { onSubmit: onSubmit as () => Promise<FormResult> })
    gateway.emitReply(submitted(SEVENTH_SUBMISSION))
    gateway.flushDeferred()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(resolveCalls(gateway)).toEqual([{ name: KitExport.ResolveForm, args: ['add', SEVENTH_SUBMISSION, REJECTED_WITHOUT_DETAIL] }])
    expect(gateway.warnings).toEqual([{ kind: SdkWarningKind.SubmitFailed, detail: 'add' }])
  })

  it('does not resolve a form whose handlers were dropped meanwhile', async () => {
    const { gateway, client } = setup()
    let finish: (result: FormResult) => void = () => undefined
    client.openForm(formPanel(), { onSubmit: () => new Promise<FormResult>((resolve) => (finish = resolve)) })
    gateway.emitReply(submitted(1))
    gateway.flushDeferred()
    gateway.emitStopped()
    finish({ outcome: FormOutcome.Accepted })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(resolveCalls(gateway)).toEqual([])
  })

  it('warns when the kit refuses resolveForm', async () => {
    const { gateway, client } = setup()
    gateway.answerWith(KitExport.ResolveForm, () => ({ status: CallStatus.Refused, errors: [] }))
    client.openForm(formPanel(), { onSubmit: () => Promise.resolve({ outcome: FormOutcome.Accepted }) })
    gateway.emitReply(submitted(THIRD_SUBMISSION))
    gateway.flushDeferred()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.CallRefused])
  })

  it('warns for a submission on a menu', () => {
    const { gateway, client } = setup()
    client.openMenu(menuPanel('add'), {})
    gateway.emitReply(submitted(1))
    gateway.flushDeferred()
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.UnknownTarget])
  })
})
