import { describe, expect, it } from 'vitest'
import {
  CALL_DONE,
  CallStatus,
  ContractErrorCode,
  ContractVersion,
  KitExport,
  NotificationTone,
  ReplyKind,
  PromptMode,
  type MenuPanel,
} from '@openmemorykit/ui/contract'
import { REPLY_QUEUE_MAX_LENGTH, SdkWarningKind } from '@openmemorykit/ui/sdk/core'
import { countFrom } from '../../contract/helpers'
import { setup, formPanel, menuPanel, radialEntry } from './fake-gateway'

const CLOSE_PANEL_CALL_INDEX = 3
const HOSTILE_ERROR_COUNT = 5000
const REFUSED_BY_KIT = { status: CallStatus.Refused, errors: [{ path: '', code: ContractErrorCode.Occupied }] }

describe('validation before the call', () => {
  it('refuses an invalid panel without calling the kit', () => {
    const { gateway, client } = setup()
    const result = client.openMenu({ ...menuPanel(), title: 3 } as unknown as MenuPanel, {})
    expect(result).toEqual({ status: CallStatus.Refused, errors: [{ path: 'title', code: ContractErrorCode.WrongType }] })
    expect(gateway.calls).toEqual([])
  })

  it('refuses an invalid identifier argument without calling the kit', () => {
    const { gateway, client } = setup()
    const result = client.closePanel('Not Valid')
    expect(result).toMatchObject({ status: CallStatus.Refused, errors: [{ path: 'panelId', code: ContractErrorCode.BadIdentifier }] })
    expect(client.removeRadialEntry('')).toMatchObject({ status: CallStatus.Refused })
    expect(client.hidePrompt('__proto__')).toMatchObject({ status: CallStatus.Refused })
    expect(client.pushMenu(menuPanel('child'), 'Bad Parent', {})).toMatchObject({ errors: [{ path: 'parentId' }] })
    expect(gateway.calls).toEqual([])
  })

  it('sends the validated copy, without unknown keys', () => {
    const { gateway, client } = setup()
    client.openMenu({ ...menuPanel(), extra: 1 } as MenuPanel, {})
    expect(gateway.calls).toEqual([{ name: KitExport.OpenPanel, args: [menuPanel()] }])
  })

  it('sends each export with its arguments', () => {
    const { gateway, client } = setup()
    const notification = { version: ContractVersion.V1, tone: NotificationTone.Info, title: 'Hi' }
    const prompt = { version: ContractVersion.V1, id: 'press', label: 'Press', mode: PromptMode.Press }
    client.openForm(formPanel(), { onSubmit: () => Promise.reject(new Error('unused')) })
    client.pushMenu(menuPanel('child'), 'main', {})
    client.updatePanel(menuPanel())
    client.closePanel('main')
    client.notify(notification)
    client.addRadialEntry(radialEntry(), () => undefined)
    client.removeRadialEntry('tools')
    client.showPrompt(prompt, () => undefined)
    client.hidePrompt('press')
    expect(gateway.calls.map((call) => call.name)).toEqual([
      KitExport.OpenPanel,
      KitExport.PushPanel,
      KitExport.UpdatePanel,
      KitExport.ClosePanel,
      KitExport.Notify,
      KitExport.AddRadialEntry,
      KitExport.RemoveRadialEntry,
      KitExport.ShowPrompt,
      KitExport.HidePrompt,
    ])
    expect(gateway.calls[1]?.args).toEqual([menuPanel('child'), 'main'])
    expect(gateway.calls[CLOSE_PANEL_CALL_INDEX]?.args).toEqual(['main'])
  })
})

describe('result of the call', () => {
  it('returns Done as is', () => {
    const { client } = setup()
    expect(client.notify({ version: ContractVersion.V1, tone: NotificationTone.Info, title: 'Hi' })).toEqual(CALL_DONE)
  })

  it('returns the refusal of the kit as is, without a warning for plain calls', () => {
    const { gateway, client } = setup()
    gateway.answerWith(KitExport.OpenPanel, () => REFUSED_BY_KIT)
    expect(client.openMenu(menuPanel(), {})).toEqual(REFUSED_BY_KIT)
    expect(gateway.warnings).toEqual([])
  })

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a string', 'done'],
    ['an unknown status', { status: 'maybe' }],
    ['a refusal without errors', { status: CallStatus.Refused }],
    ['a function', () => 1],
  ])('turns %s into a refusal and a warning', (_label, answer) => {
    const { gateway, client } = setup()
    gateway.answerWith(KitExport.Notify, () => answer)
    const result = client.notify({ version: ContractVersion.V1, tone: NotificationTone.Info, title: 'Hi' })
    expect(result).toEqual({ status: CallStatus.Refused, errors: [{ path: '', code: ContractErrorCode.WrongType, detail: 'callResult' }] })
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.InvalidCallResult])
  })

  it('turns a throwing call into a refusal and a warning', () => {
    const { gateway, client } = setup()
    gateway.answerWith(KitExport.Notify, () => {
      throw new Error('boom')
    })
    const result = client.notify({ version: ContractVersion.V1, tone: NotificationTone.Info, title: 'Hi' })
    expect(result).toMatchObject({ status: CallStatus.Refused, errors: [{ code: ContractErrorCode.WrongType, detail: 'callResult' }] })
    expect(gateway.warnings).toHaveLength(1)
    expect(gateway.warnings[0]?.kind).toBe(SdkWarningKind.InvalidCallResult)
    expect(gateway.warnings[0]?.detail).not.toContain('boom')
  })

  it('bounds the errors of a hostile refusal', () => {
    const { gateway, client } = setup()
    const errors = Array.from({ length: HOSTILE_ERROR_COUNT }, () => ({ path: 'x', code: ContractErrorCode.Occupied }))
    gateway.answerWith(KitExport.Notify, () => ({ status: CallStatus.Refused, errors }))
    const result = client.notify({ version: ContractVersion.V1, tone: NotificationTone.Info, title: 'Hi' })
    expect(result).toMatchObject({ status: CallStatus.Refused, errors: [{ detail: 'callResult' }] })
  })
})

describe('handlers are registered only after Done', () => {
  it('ignores the replies of a panel the kit refused', () => {
    const { gateway, client } = setup()
    const selected: string[] = []
    gateway.answerWith(KitExport.OpenPanel, () => REFUSED_BY_KIT)
    client.openMenu(menuPanel(), { onSelect: (itemId) => selected.push(itemId) })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'main', itemId: 'next' })
    gateway.flushDeferred()
    expect(selected).toEqual([])
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.UnknownTarget])
  })

  it('does not register a panel whose result is unreadable', () => {
    const { gateway, client } = setup()
    const selected: string[] = []
    gateway.answerWith(KitExport.OpenPanel, () => 'garbage')
    client.openMenu(menuPanel(), { onSelect: (itemId) => selected.push(itemId) })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'main', itemId: 'next' })
    gateway.flushDeferred()
    expect(selected).toEqual([])
  })
})

describe('confirm', () => {
  const request = { version: ContractVersion.V1, id: 'sure', title: 'Sure?', text: 'Really?', confirmLabel: 'Yes' }

  it('settles with the answer of the player', async () => {
    const { gateway, client } = setup()
    const yes = client.confirm(request)
    gateway.emitReply({ kind: ReplyKind.ConfirmAnswered, confirmId: 'sure', confirmed: true })
    gateway.flushDeferred()
    await expect(yes).resolves.toBe(true)
  })

  it('settles to false and warns when the kit refuses', async () => {
    const { gateway, client } = setup()
    gateway.answerWith(KitExport.Confirm, () => REFUSED_BY_KIT)
    await expect(client.confirm(request)).resolves.toBe(false)
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.CallRefused])
  })

  it('settles to false and warns when the request is invalid', async () => {
    const { gateway, client } = setup()
    await expect(client.confirm({ ...request, id: 'Not Valid' })).resolves.toBe(false)
    expect(gateway.calls).toEqual([])
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.CallRefused])
  })

  it('settles the first promise to false when the same id is confirmed again while it waits', async () => {
    const { gateway, client } = setup()
    const first = client.confirm(request)
    const second = client.confirm(request)
    gateway.emitReply({ kind: ReplyKind.ConfirmAnswered, confirmId: 'sure', confirmed: true })
    gateway.flushDeferred()
    await expect(first).resolves.toBe(false)
    await expect(second).resolves.toBe(true)
  })

  it('binds an answer to its own promise when the id is reused before delivery', async () => {
    const { gateway, client } = setup()
    const first = client.confirm(request)
    gateway.emitReply({ kind: ReplyKind.ConfirmAnswered, confirmId: 'sure', confirmed: true })
    const second = client.confirm(request)
    gateway.emitReply({ kind: ReplyKind.ConfirmAnswered, confirmId: 'sure', confirmed: false })
    gateway.flushDeferred()
    await expect(first).resolves.toBe(true)
    await expect(second).resolves.toBe(false)
    expect(gateway.warnings).toEqual([])
  })

  it('does not lose an answer when the reply queue is saturated', async () => {
    const { gateway, client } = setup()
    const answer = client.confirm(request)
    countFrom(REPLY_QUEUE_MAX_LENGTH).forEach(() => gateway.emitReply({ kind: ReplyKind.PromptCompleted, promptId: 'ghost' }))
    gateway.emitReply({ kind: ReplyKind.ConfirmAnswered, confirmId: 'sure', confirmed: true })
    expect(gateway.warnings).toEqual([])
    gateway.flushDeferred()
    await expect(answer).resolves.toBe(true)
  })

  it('settles in a deferred task, not inside the reply call', () => {
    const { gateway, client } = setup()
    void client.confirm(request)
    gateway.emitReply({ kind: ReplyKind.ConfirmAnswered, confirmId: 'sure', confirmed: true })
    expect(gateway.pendingTasks()).toBe(1)
  })

  it('warns for an answer nobody waits for', () => {
    const { gateway } = setup()
    gateway.emitReply({ kind: ReplyKind.ConfirmAnswered, confirmId: 'ghost', confirmed: true })
    gateway.flushDeferred()
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.UnknownTarget])
  })
})

describe('hidePrompt', () => {
  it('keeps the prompt when the kit refuses to hide it', () => {
    const { gateway, client } = setup()
    let completed = 0
    client.showPrompt({ version: ContractVersion.V1, id: 'press', label: 'Press', mode: PromptMode.Press }, () => (completed += 1))
    gateway.answerWith(KitExport.HidePrompt, () => REFUSED_BY_KIT)
    expect(client.hidePrompt('press')).toEqual(REFUSED_BY_KIT)
    gateway.emitReply({ kind: ReplyKind.PromptCompleted, promptId: 'press' })
    gateway.flushDeferred()
    expect(completed).toBe(1)
  })
})
