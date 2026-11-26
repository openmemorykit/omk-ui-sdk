import { describe, expect, it } from 'vitest'
import { CallStatus, ContractVersion, NotificationTone, KitExport, MAX_REPORTED_ERRORS, ReplyKind } from '@openmemorykit/ui/contract'
import { REPLY_QUEUE_MAX_LENGTH, SdkWarningKind } from '@openmemorykit/ui/sdk/core'
import { countFrom } from '../../contract/helpers'
import { nestedArrays } from '../../validation/helpers'
import { setup, menuPanel } from './fake-gateway'

const INVALID_REPLY_COUNT = 10_000
const INVALID_BUDGET_MS = 400
const NESTED_BUDGET_MS = 100
const DEEPEST = 100_000
const DEEP = 10_000
const MEDIUM = 30
const SHALLOW = 18
const HOSTILE_KEY_LENGTH = 300_000
const DETAIL_MAX_LENGTH = 300
const LONG_KEY_LENGTH = 100_000
const LONG_TEXT_LENGTH = 500
const OVERFLOW = 5
const DRAIN_ROUNDS = 2
const OVERFLOW_FACTOR = 3
const HOSTILE_ERRORS_FACTOR = 3
const TWO_WARNINGS = 2
const PASSES = 3
const BIG_BUDGET_MS = 50
const BIG_VALUE_COUNT = 1000

function elapsed(task: () => void): number {
  const start = performance.now()
  task()
  return performance.now() - start
}

function invalidReply(index: number): unknown {
  const variants = [
    { kind: 'nope' },
    { kind: ReplyKind.ItemSelected, panelId: 'main' },
    { kind: ReplyKind.PanelClosed, panelId: 'main', reason: 'sideways' },
    { kind: ReplyKind.ConfirmAnswered, confirmId: 'sure', confirmed: 'yes' },
    { kind: ReplyKind.FormSubmitted, panelId: 'main', submissionId: -1, values: {} },
    'text',
    null,
    [index],
  ]
  return variants[index % variants.length]
}

describe('hostile replies', () => {
  it('turns 10 000 invalid replies into as many warnings and runs no handler', () => {
    const { gateway, client } = setup()
    let calls = 0
    client.openMenu(menuPanel(), { onSelect: () => (calls += 1), onChange: () => (calls += 1), onClose: () => (calls += 1) })
    const run = (): number =>
      elapsed(() => {
        countFrom(INVALID_REPLY_COUNT).forEach((index) => gateway.emitReply(invalidReply(index)))
        gateway.flushDeferred()
      })
    run()
    gateway.warnings.splice(0)
    const measured = run()
    expect(gateway.warnings).toHaveLength(INVALID_REPLY_COUNT)
    expect(gateway.warnings.every((warning) => warning.kind === SdkWarningKind.InvalidReply)).toBe(true)
    expect(calls).toBe(0)
    expect(measured).toBeLessThan(INVALID_BUDGET_MS)
  })

  it.each([DEEPEST, DEEP, MEDIUM, SHALLOW])('refuses a reply nested over %i levels with one warning and no RangeError', (depth) => {
    const { gateway } = setup()
    const run = (): number => elapsed(() => gateway.emitReply(nestedArrays(depth, 'x')))
    run()
    gateway.warnings.splice(0)
    const measured = run()
    gateway.flushDeferred()
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.InvalidReply])
    expect(measured).toBeLessThan(NESTED_BUDGET_MS)
  })

  it('refuses a reply that contains itself', () => {
    const { gateway } = setup()
    const loop: Record<string, unknown> = { kind: ReplyKind.ItemSelected }
    loop['self'] = loop
    expect(() => gateway.emitReply(loop)).not.toThrow()
    gateway.flushDeferred()
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.InvalidReply])
  })

  it('never lets a getter or a proxy throw out of onReply', () => {
    const { gateway } = setup()
    const booby = { kind: ReplyKind.ItemSelected, get panelId(): string { throw new Error('boom') } }
    const proxy = new Proxy({}, { ownKeys: () => { throw new Error('boom') } })
    expect(() => {
      gateway.emitReply(booby)
      gateway.emitReply(proxy)
    }).not.toThrow()
    gateway.flushDeferred()
    expect(gateway.warnings).toHaveLength(TWO_WARNINGS)
  })

  it('keeps warning details short and free of the hostile content', () => {
    const { gateway } = setup()
    const hostileKey = 'k'.repeat(HOSTILE_KEY_LENGTH)
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'main', itemId: 'x', [hostileKey]: 1 })
    gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'Evil Secret', itemId: 'x' })
    gateway.flushDeferred()
    expect(gateway.warnings.length).toBeGreaterThan(0)
    gateway.warnings.forEach((warning) => {
      expect(warning.detail.length).toBeLessThanOrEqual(DETAIL_MAX_LENGTH)
      expect(warning.detail).not.toContain('Evil Secret')
    })
  })

  it('cuts the detail of a warning built from a long hostile key', () => {
    const { gateway } = setup()
    const values = { [`v${'k'.repeat(LONG_KEY_LENGTH)}`]: 1 }
    gateway.emitReply({ kind: ReplyKind.FormSubmitted, panelId: 'add', submissionId: 1, values })
    expect(gateway.warnings).toHaveLength(1)
    expect(gateway.warnings[0]?.detail.length).toBeLessThanOrEqual(DETAIL_MAX_LENGTH)
    expect(gateway.warnings[0]?.detail.length).toBeLessThan(LONG_KEY_LENGTH)
  })

  it('validates a large invalid form reply once, within a budget', () => {
    const { gateway } = setup()
    const values = Object.fromEntries(countFrom(BIG_VALUE_COUNT).map((index) => [`f${index}`, index]))
    const reply = { kind: ReplyKind.FormSubmitted, panelId: 'add', submissionId: 1, values }
    elapsed(() => gateway.emitReply(reply))
    const measured = countFrom(PASSES).reduce((total) => total + elapsed(() => gateway.emitReply(reply)), 0) / PASSES
    expect(gateway.warnings.every((warning) => warning.kind === SdkWarningKind.InvalidReply)).toBe(true)
    expect(measured).toBeLessThan(BIG_BUDGET_MS)
  })

  it('refuses a reply over the size limit', () => {
    const { gateway } = setup()
    const values = Object.fromEntries(countFrom(BIG_VALUE_COUNT).map((index) => [`f${index}`, 'x'.repeat(LONG_TEXT_LENGTH)]))
    gateway.emitReply({ kind: ReplyKind.FormSubmitted, panelId: 'add', submissionId: 1, values })
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.InvalidReply])
  })
})

describe('queue bound', () => {
  it('drops the replies over the bound with one warning each, and delivers the others in order', () => {
    const { gateway, client } = setup()
    const selected: string[] = []
    client.openMenu(menuPanel(), { onSelect: (itemId) => selected.push(itemId) })
    const total = REPLY_QUEUE_MAX_LENGTH + OVERFLOW
    countFrom(total).forEach((index) => gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'main', itemId: `i${index}` }))
    expect(gateway.warnings).toHaveLength(OVERFLOW)
    expect(gateway.warnings.every((warning) => warning.kind === SdkWarningKind.InvalidReply)).toBe(true)
    gateway.flushDeferred()
    expect(selected).toHaveLength(REPLY_QUEUE_MAX_LENGTH)
    expect(selected[0]).toBe('i0')
    expect(selected[REPLY_QUEUE_MAX_LENGTH - 1]).toBe(`i${REPLY_QUEUE_MAX_LENGTH - 1}`)
  })

  it('accepts new replies once the queue has drained', () => {
    const { gateway, client } = setup()
    let received = 0
    client.openMenu(menuPanel(), { onSelect: () => (received += 1) })
    const burst = (): void => countFrom(REPLY_QUEUE_MAX_LENGTH + 1).forEach(() => gateway.emitReply({ kind: ReplyKind.ItemSelected, panelId: 'main', itemId: 'x' }))
    burst()
    gateway.flushDeferred()
    burst()
    gateway.flushDeferred()
    expect(received).toBe(REPLY_QUEUE_MAX_LENGTH * DRAIN_ROUNDS)
  })

  it('schedules no more tasks than it holds replies', () => {
    const { gateway } = setup()
    countFrom(REPLY_QUEUE_MAX_LENGTH * OVERFLOW_FACTOR).forEach(() => gateway.emitReply({ kind: ReplyKind.PromptCompleted, promptId: 'ghost' }))
    expect(gateway.pendingTasks()).toBe(REPLY_QUEUE_MAX_LENGTH)
  })
})

describe('hostile call results', () => {
  it('survives a result nested over 100 000 levels', () => {
    const { gateway, client } = setup()
    gateway.answerWith(KitExport.Notify, () => nestedArrays(DEEPEST, 'x'))
    const result = client.notify({ version: ContractVersion.V1, tone: NotificationTone.Info, title: 'Hi' })
    expect(result).toMatchObject({ status: CallStatus.Refused, errors: [{ detail: 'callResult' }] })
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.InvalidCallResult])
  })

  it('caps the errors of a refusal it builds itself', () => {
    const { client } = setup()
    const items = countFrom(MAX_REPORTED_ERRORS * HOSTILE_ERRORS_FACTOR).map(() => ({ kind: 'nope' }))
    const result = client.openMenu({ ...menuPanel(), items } as never, {})
    expect(result).toMatchObject({ status: CallStatus.Refused })
    expect('errors' in result && result.errors.length).toBeLessThanOrEqual(MAX_REPORTED_ERRORS)
  })
})
