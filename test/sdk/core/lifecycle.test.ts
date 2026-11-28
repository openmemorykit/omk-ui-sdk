import { describe, expect, it } from 'vitest'
import { CallStatus, CloseReason, ContractVersion, KitExport, PromptMode, ReplyKind } from '@openmemorykit/ui/contract'
import { SdkWarningKind } from '@openmemorykit/ui/sdk/core'
import { setup, type FakeGateway, menuPanel, radialEntry } from './fake-gateway'

const INITIAL_REGISTRATIONS = 2
const REGISTRATIONS_AFTER_RETRY = 3
const request = { version: ContractVersion.V1, id: 'sure', title: 'Sure?', text: 'Really?', confirmLabel: 'Yes' }

describe.each([
  ['kit stopped', (gateway: FakeGateway) => gateway.emitStopped()],
])('on %s', (_label, trigger) => {
  it('settles pending confirmations to false', async () => {
    const { gateway, client } = setup()
    const pending = client.confirm(request)
    trigger(gateway)
    await expect(pending).resolves.toBe(false)
  })

  it('defers onClose(KitStopped) for every panel, then empties the table', () => {
    const { gateway, client } = setup()
    const closed: string[] = []
    const selected: string[] = []
    client.openMenu(menuPanel('a'), { onClose: (reason) => closed.push(`a:${reason}`), onSelect: (itemId) => selected.push(itemId) })
    client.openMenu(menuPanel('b'), { onClose: (reason) => closed.push(`b:${reason}`) })
    trigger(gateway)
    expect(closed).toEqual([])
    gateway.flushDeferred()
    expect(closed).toEqual([`a:${CloseReason.KitStopped}`, `b:${CloseReason.KitStopped}`])
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'a', itemId: 'x' })
    gateway.flushDeferred()
    expect(selected).toEqual([])
    expect(gateway.warnings).toHaveLength(1)
  })

  it('drops replies queued before the restart', () => {
    const { gateway, client } = setup()
    const closed: string[] = []
    client.openMenu(menuPanel(), { onClose: (reason) => closed.push(reason) })
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'main', reason: CloseReason.Back })
    trigger(gateway)
    gateway.flushDeferred()
    expect(closed).toEqual([CloseReason.KitStopped])
    expect(gateway.warnings).toEqual([])
  })

  it('closes every instance of a panel id with KitStopped', () => {
    const { gateway, client } = setup()
    const closed: string[] = []
    client.openMenu(menuPanel('shop'), { onClose: (reason) => closed.push(`one:${reason}`) })
    client.openMenu(menuPanel('shop'), { onClose: (reason) => closed.push(`two:${reason}`) })
    trigger(gateway)
    gateway.flushDeferred()
    expect(closed).toEqual([`one:${CloseReason.KitStopped}`, `two:${CloseReason.KitStopped}`])
  })

  it('forgets prompts', () => {
    const { gateway, client } = setup()
    let completed = 0
    client.showPrompt({ version: ContractVersion.V1, id: 'press', label: 'Press', mode: PromptMode.Press }, () => (completed += 1))
    trigger(gateway)
    gateway.emitReply({ kind: ReplyKind.PromptCompleted, promptId: 'press' })
    gateway.flushDeferred()
    expect(completed).toBe(0)
  })
})

describe('on kit ready without a stop', () => {
  it('keeps panels open, with their handlers, and calls no onClose', () => {
    const { gateway, client } = setup()
    const trace: string[] = []
    client.openMenu(menuPanel('a'), { onSelect: (itemId) => trace.push(`select:${itemId}`), onClose: (reason) => trace.push(`close:${reason}`) })
    gateway.emitReady()
    gateway.flushDeferred()
    expect(trace).toEqual([])
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'a', itemId: 'next' })
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'a', reason: CloseReason.Back })
    gateway.flushDeferred()
    expect(trace).toEqual(['select:next', `close:${CloseReason.Back}`])
    expect(gateway.warnings).toEqual([])
  })

  it('leaves pending confirmations waiting for their answer', async () => {
    const { gateway, client } = setup()
    const pending = client.confirm(request)
    gateway.emitReady()
    gateway.emitReply({ kind: ReplyKind.ConfirmAnswered, confirmId: 'sure', confirmed: true })
    gateway.flushDeferred()
    await expect(pending).resolves.toBe(true)
  })

  it('still delivers replies queued before it, and keeps prompts', () => {
    const { gateway, client } = setup()
    const trace: string[] = []
    client.openMenu(menuPanel('a'), { onSelect: (itemId) => trace.push(`select:${itemId}`) })
    client.showPrompt({ version: ContractVersion.V1, id: 'press', label: 'Press', mode: PromptMode.Press }, () => trace.push('prompt'))
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'a', itemId: 'early' })
    gateway.emitReady()
    gateway.emitReply({ kind: ReplyKind.PromptCompleted, promptId: 'press' })
    gateway.flushDeferred()
    expect(trace).toEqual(['select:early', 'prompt'])
  })

  it('registers radial entries again without a warning when the kit replaces them', () => {
    const { gateway, client } = setup()
    client.addRadialEntry(radialEntry('one'), () => undefined)
    gateway.emitReady()
    expect(gateway.calls.filter((call) => call.name === KitExport.AddRadialEntry)).toHaveLength(INITIAL_REGISTRATIONS)
    expect(gateway.warnings).toEqual([])
  })
})

describe('on kit stopped', () => {
  it('does not register radial entries again before the kit is ready', () => {
    const { gateway, client } = setup()
    client.addRadialEntry(radialEntry('one'), () => undefined)
    gateway.emitStopped()
    expect(gateway.calls.filter((call) => call.name === KitExport.AddRadialEntry)).toHaveLength(1)
  })
})

describe('replies scheduled before a restart', () => {
  it('are not delivered after it, even when a new panel is already registered', () => {
    const { gateway, client } = setup()
    const trace: string[] = []
    client.openMenu(menuPanel('a'), { onSelect: (itemId) => trace.push(`a.select:${itemId}`), onClose: (reason) => trace.push(`a.close:${reason}`) })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'a', itemId: 'old' })
    gateway.emitStopped()
    gateway.emitReady()
    client.openMenu(menuPanel('b'), { onSelect: (itemId) => trace.push(`b.select:${itemId}`) })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'b', itemId: 'new' })
    gateway.flushDeferred()
    expect(trace).toEqual([`a.close:${CloseReason.KitStopped}`, 'b.select:new'])
  })
})

describe('radial entries', () => {
  const radialCalls = (gateway: FakeGateway): readonly (readonly unknown[])[] => gateway.calls.filter((call) => call.name === KitExport.AddRadialEntry).map((call) => call.args)

  it('registers again on ready, in the order of addition, with the same handlers', () => {
    const { gateway, client } = setup()
    const chosen: string[] = []
    client.addRadialEntry(radialEntry('one'), () => chosen.push('one'))
    client.addRadialEntry(radialEntry('two'), () => chosen.push('two'))
    gateway.emitStopped()
    expect(radialCalls(gateway)).toHaveLength(INITIAL_REGISTRATIONS)
    gateway.emitReady()
    expect(radialCalls(gateway).slice(INITIAL_REGISTRATIONS)).toEqual([[radialEntry('one')], [radialEntry('two')]])
    gateway.emitReply({ kind: ReplyKind.RadialSelected, entryId: 'two' })
    gateway.flushDeferred()
    expect(chosen).toEqual(['two'])
  })

  it('does not register again an entry removed with Done', () => {
    const { gateway, client } = setup()
    client.addRadialEntry(radialEntry('one'), () => undefined)
    client.addRadialEntry(radialEntry('two'), () => undefined)
    expect(client.removeRadialEntry('one').status).toBe(CallStatus.Done)
    gateway.emitReady()
    expect(radialCalls(gateway).slice(INITIAL_REGISTRATIONS)).toEqual([[radialEntry('two')]])
  })

  it('keeps an entry whose removal was refused', () => {
    const { gateway, client } = setup()
    client.addRadialEntry(radialEntry('one'), () => undefined)
    gateway.answerWith(KitExport.RemoveRadialEntry, () => ({ status: CallStatus.Refused, errors: [] }))
    client.removeRadialEntry('one')
    gateway.emitReady()
    expect(radialCalls(gateway)).toHaveLength(INITIAL_REGISTRATIONS)
  })

  it('does not keep an entry the kit refused', () => {
    const { gateway, client } = setup()
    gateway.answerWith(KitExport.AddRadialEntry, () => ({ status: CallStatus.Refused, errors: [] }))
    client.addRadialEntry(radialEntry('one'), () => undefined)
    gateway.emitReady()
    expect(radialCalls(gateway)).toHaveLength(1)
  })

  it('registers an entry added twice only once, at its last position', () => {
    const { gateway, client } = setup()
    client.addRadialEntry(radialEntry('one'), () => undefined)
    client.addRadialEntry(radialEntry('two'), () => undefined)
    client.addRadialEntry(radialEntry('one'), () => undefined)
    gateway.emitReady()
    expect(radialCalls(gateway).slice(REGISTRATIONS_AFTER_RETRY)).toEqual([[radialEntry('two')], [radialEntry('one')]])
  })

  it('warns when the kit refuses a re-registration', () => {
    const { gateway, client } = setup()
    client.addRadialEntry(radialEntry('one'), () => undefined)
    gateway.answerWith(KitExport.AddRadialEntry, () => ({ status: CallStatus.Refused, errors: [] }))
    gateway.emitReady()
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.CallRefused])
  })
})
