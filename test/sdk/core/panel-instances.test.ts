import { describe, expect, it } from 'vitest'
import { CallStatus, CloseReason, FormOutcome, KitExport, ReplyKind, type FormResult } from '@openmemorykit/ui/contract'
import { PANEL_INSTANCES_MAX, REPLY_QUEUE_MAX_LENGTH, SdkWarningKind } from '@openmemorykit/ui/sdk/core'
import { countFrom } from '../../contract/helpers'
import { formPanel, menuPanel, setup } from './fake-gateway'

const EVICTION_AND_LATE_WARNINGS = 2
const EVICTED_INDEX = 1
const FIRST_LIVE_INDEX = 2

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

  it('closes the evicted instance at once and matches the next PanelClosed replies to the live instances', () => {
    const { gateway, client } = setup()
    const trace: string[] = []
    const open = (index: number): void =>
      void client.openMenu(menuPanel('shop'), {
        onSelect: (itemId) => trace.push(`${index}.select:${itemId}`),
        onClose: (reason) => trace.push(`${index}.close:${reason}`),
      })
    const closeOne = (): void => gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'shop', reason: CloseReason.ClosedByOwner })
    countFrom(PANEL_INSTANCES_MAX + 1).forEach(open)
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.UnknownTarget])
    gateway.flushDeferred()
    expect(trace).toEqual([`0.close:${CloseReason.ClosedByOwner}`])
    countFrom(PANEL_INSTANCES_MAX).forEach(closeOne)
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'shop', itemId: 'next' })
    gateway.flushDeferred()
    expect(trace.slice(1)).toEqual([...countFrom(PANEL_INSTANCES_MAX - 1).map((index) => `${index + 1}.close:${CloseReason.ClosedByOwner}`), `${PANEL_INSTANCES_MAX}.select:next`])
    closeOne()
    gateway.flushDeferred()
    expect(trace.at(-1)).toBe(`${PANEL_INSTANCES_MAX}.close:${CloseReason.ClosedByOwner}`)
    expect(gateway.warnings).toHaveLength(1)
  })

  it('evicts the oldest instance that no PanelClosed has claimed', () => {
    const { gateway, client } = setup()
    const trace: string[] = []
    const open = (index: number): void =>
      void client.openMenu(menuPanel('shop'), { onSelect: (itemId) => trace.push(`${index}.select:${itemId}`), onClose: (reason) => trace.push(`${index}.close:${reason}`) })
    const closeOne = (): void => gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'shop', reason: CloseReason.Back })
    countFrom(PANEL_INSTANCES_MAX).forEach(open)
    closeOne()
    open(PANEL_INSTANCES_MAX)
    open(PANEL_INSTANCES_MAX + 1)
    gateway.flushDeferred()
    expect(trace).toEqual([`0.close:${CloseReason.Back}`, `${EVICTED_INDEX}.close:${CloseReason.ClosedByOwner}`])
    countFrom(PANEL_INSTANCES_MAX).forEach(closeOne)
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'shop', itemId: 'alive' })
    gateway.flushDeferred()
    const closedLive = countFrom(PANEL_INSTANCES_MAX - 1).map((index) => `${index + FIRST_LIVE_INDEX}.close:${CloseReason.Back}`)
    expect(trace.slice(FIRST_LIVE_INDEX)).toEqual([...closedLive, `${PANEL_INSTANCES_MAX + 1}.select:alive`])
  })

  it('does not count instances already claimed by a PanelClosed against the bound', () => {
    const { gateway, client } = setup()
    countFrom(PANEL_INSTANCES_MAX).forEach(() => client.openMenu(menuPanel('shop'), {}))
    countFrom(PANEL_INSTANCES_MAX - 1).forEach(() => gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'shop', reason: CloseReason.Back }))
    client.openMenu(menuPanel('shop'), {})
    expect(gateway.warnings).toEqual([])
  })

  it('never delivers a reply received for an evicted instance to a younger one', () => {
    const { gateway, client } = setup()
    const trace: string[] = []
    const open = (index: number): void => void client.openMenu(menuPanel('shop'), { onSelect: (itemId) => trace.push(`${index}.select:${itemId}`) })
    countFrom(PANEL_INSTANCES_MAX).forEach(open)
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'shop', itemId: 'for0' })
    open(PANEL_INSTANCES_MAX)
    gateway.flushDeferred()
    expect(trace).toEqual([])
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.UnknownTarget, SdkWarningKind.UnknownTarget])
  })

  it('drops with a warning a reply received while an evicted instance still awaits its PanelClosed', () => {
    const { gateway, client } = setup()
    const trace: string[] = []
    countFrom(PANEL_INSTANCES_MAX + 1).forEach((index) => client.openMenu(menuPanel('shop'), { onSelect: (itemId) => trace.push(`${index}.select:${itemId}`) }))
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'shop', itemId: 'late' })
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'shop', reason: CloseReason.ClosedByOwner })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'shop', itemId: 'alive' })
    gateway.flushDeferred()
    expect(trace).toEqual(['1.select:alive'])
    expect(gateway.warnings).toHaveLength(EVICTION_AND_LATE_WARNINGS)
  })

  it('forgets the evicted count on restart', () => {
    const { gateway, client } = setup()
    countFrom(PANEL_INSTANCES_MAX + 1).forEach(() => client.openMenu(menuPanel('shop'), {}))
    gateway.emitStopped()
    const closed: string[] = []
    client.openMenu(menuPanel('shop'), { onClose: (reason) => closed.push(reason) })
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'shop', reason: CloseReason.Back })
    gateway.flushDeferred()
    expect(closed).toEqual([CloseReason.Back])
  })

  it('closes the instance when PanelClosed arrives with a saturated reply queue', () => {
    const { gateway, client } = setup()
    const closed: string[] = []
    client.openMenu(menuPanel('shop'), { onClose: (reason) => closed.push(reason) })
    countFrom(REPLY_QUEUE_MAX_LENGTH).forEach(() => gateway.emitReply({ kind: ReplyKind.PromptCompleted, promptId: 'ghost' }))
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'shop', reason: CloseReason.Back })
    gateway.flushDeferred()
    expect(closed).toEqual([CloseReason.Back])
  })

  it('delivers the replies received before a PanelClosed to the instance it closes', () => {
    const { gateway, client } = setup()
    const trace: string[] = []
    client.openMenu(menuPanel('shop'), { onSelect: (itemId) => trace.push(`select:${itemId}`), onClose: (reason) => trace.push(`close:${reason}`) })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'shop', itemId: 'last' })
    gateway.emitReply({ kind: ReplyKind.PanelClosed, panelId: 'shop', reason: CloseReason.Back })
    gateway.flushDeferred()
    expect(trace).toEqual(['select:last', `close:${CloseReason.Back}`])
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
