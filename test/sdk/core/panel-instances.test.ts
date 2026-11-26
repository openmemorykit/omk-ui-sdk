import { describe, expect, it } from 'vitest'
import { CallStatus, CloseReason, FormOutcome, KitExport, ReplyKind, type FormResult } from '@openmemorykit/ui/contract'
import { PANEL_INSTANCES_MAX, SdkWarningKind } from '@openmemorykit/ui/sdk/core'
import { countFrom } from '../../contract/helpers'
import { formPanel, menuPanel, setup } from './fake-gateway'

describe('several instances of one panel id', () => {
  it('keeps the new handlers when the panel is closed then reopened with the same id', () => {
    const { gateway, client } = setup()
    const trace: string[] = []
    client.openMenu(menuPanel('shop'), { onClose: (reason) => trace.push(`old.close:${reason}`) })
    client.closePanel('shop')
    client.openMenu(menuPanel('shop'), { onSelect: (itemId) => trace.push(`new.select:${itemId}`), onClose: (reason) => trace.push(`new.close:${reason}`) })
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'shop', reason: CloseReason.ClosedByOwner })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'shop', itemId: 'next' })
    gateway.flushDeferred()
    expect(trace).toEqual([`old.close:${CloseReason.ClosedByOwner}`, 'new.select:next'])
    expect(gateway.warnings).toEqual([])
  })

  it('keeps the new handlers when openMenu replaces its own panel with the same id', () => {
    const { gateway, client } = setup()
    const trace: string[] = []
    const reopen = (): void => void client.openMenu(menuPanel('shop'), { onSelect: (itemId) => trace.push(`new.select:${itemId}`) })
    client.openMenu(menuPanel('shop'), { onSelect: reopen, onClose: (reason) => trace.push(`old.close:${reason}`) })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'shop', itemId: 'next' })
    gateway.flushDeferred()
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'shop', reason: CloseReason.ClosedByOwner })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'shop', itemId: 'next' })
    gateway.flushDeferred()
    expect(trace).toEqual([`old.close:${CloseReason.ClosedByOwner}`, 'new.select:next'])
  })

  it('closes the oldest instance first, then the next one', () => {
    const { gateway, client } = setup()
    const trace: string[] = []
    client.openMenu(menuPanel('shop'), { onClose: (reason) => trace.push(`first:${reason}`) })
    client.openMenu(menuPanel('shop'), { onClose: (reason) => trace.push(`second:${reason}`) })
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'shop', reason: CloseReason.ClosedByOwner })
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'shop', reason: CloseReason.Back })
    gateway.flushDeferred()
    expect(trace).toEqual([`first:${CloseReason.ClosedByOwner}`, `second:${CloseReason.Back}`])
  })

  it('warns, without throwing, for a PanelClosed when no instance is left', () => {
    const { gateway, client } = setup()
    client.openMenu(menuPanel('shop'), {})
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'shop', reason: CloseReason.Back })
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'shop', reason: CloseReason.Back })
    expect(() => gateway.flushDeferred()).not.toThrow()
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.UnknownTarget])
  })

  it('bounds the instances kept for one panel id and warns when it evicts', () => {
    const { gateway, client } = setup()
    const closed: number[] = []
    countFrom(PANEL_INSTANCES_MAX + 1).forEach((index) => client.openMenu(menuPanel('shop'), { onClose: () => closed.push(index) }))
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.UnknownTarget])
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'shop', reason: CloseReason.Back })
    gateway.flushDeferred()
    expect(closed).toEqual([1])
  })

  it('sends the submission only while its own instance is the oldest', async () => {
    const { gateway, client } = setup()
    let finish: (result: FormResult) => void = () => undefined
    client.openForm(formPanel(), { onSubmit: () => new Promise<FormResult>((resolve) => (finish = resolve)) })
    gateway.emitReply({ kind: ReplyKind.FormSubmitted, panelId: 'add', submissionId: 1, values: {} })
    gateway.flushDeferred()
    client.openForm(formPanel(), { onSubmit: () => Promise.resolve({ outcome: FormOutcome.Accepted }) })
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'add', reason: CloseReason.ClosedByOwner })
    gateway.flushDeferred()
    finish({ outcome: FormOutcome.Accepted })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(gateway.calls.filter((call) => call.name === KitExport.ResolveForm)).toEqual([])
  })
})

describe('pushMenu', () => {
  it('registers the child handlers and keeps those of the parent', () => {
    const { gateway, client } = setup()
    const trace: string[] = []
    client.openMenu(menuPanel('parent'), { onSelect: (itemId) => trace.push(`parent.select:${itemId}`), onClose: (reason) => trace.push(`parent.close:${reason}`) })
    expect(client.pushMenu(menuPanel('child'), 'parent', { onSelect: (itemId) => trace.push(`child.select:${itemId}`), onClose: (reason) => trace.push(`child.close:${reason}`) }).status).toBe(CallStatus.Done)
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'child', itemId: 'a' })
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'child', reason: CloseReason.Discarded })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'parent', itemId: 'b' })
    gateway.flushDeferred()
    expect(trace).toEqual(['child.select:a', `child.close:${CloseReason.Discarded}`, 'parent.select:b'])
  })

  it('registers nothing when the kit refuses the push', () => {
    const { gateway, client } = setup()
    const selected: string[] = []
    gateway.answerWith(KitExport.PushPanel, () => ({ status: CallStatus.Refused, errors: [] }))
    client.pushMenu(menuPanel('child'), 'parent', { onSelect: (itemId) => selected.push(itemId) })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'child', itemId: 'a' })
    gateway.flushDeferred()
    expect(selected).toEqual([])
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.UnknownTarget])
  })
})
