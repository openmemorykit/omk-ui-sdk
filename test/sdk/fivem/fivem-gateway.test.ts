import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ONE_LINE_PER_OPERATION_INTERVAL_MS } from '@openmemorykit/core/shared'
import { KIT_READY_EVENT, KIT_RESOURCE, KitExport, REPLY_EXPORT } from '@openmemorykit/ui/contract'
import { SdkWarningKind, type KitGateway } from '@openmemorykit/ui/sdk/core'
import { createFivemGateway } from '@openmemorykit/ui/sdk'
import { createFivemWorld, RESOURCE_STOP_EVENT, type FivemWorld } from './fivem-world'

const CHEATER = 'cheater'
const FORGED_ATTEMPTS = 100
const REPLY = { kind: 'promptCompleted', promptId: 'press' }
const NOT_A_NAME = 42
const OTHER_CASE_CALLERS = ['OMK_UI', 'Omk_ui', ' omk_ui', 'omk_ui ']
const FORGING_CALLERS = [CHEATER, '', undefined, null, NOT_A_NAME, ...OTHER_CASE_CALLERS]
const NOTIFICATION = { title: 'Hi' }
const SECOND_ARGUMENT = 2
const HUGE_DETAIL_LENGTH = 10_000
const DETAIL_MAX_UNITS = 200
const EMOJI = '\u{1F600}'
const invalidReplyPrefix = '[omk_ui sdk] invalidReply: '
const printedDetail = (line: string | undefined): string[] => Array.from(line?.slice(invalidReplyPrefix.length) ?? '')
const forgedLine = (event: string, caller: string): string => `[omk_ui sdk] forgedCall: ${event} from ${caller}`

let world: FivemWorld
let gateway: KitGateway

beforeEach(() => {
  world = createFivemWorld()
  gateway = createFivemGateway()
})

afterEach(() => world.restore())

describe('call', () => {
  it('forwards the arguments to the kit export and returns its result', () => {
    world.kitAnswers(KitExport.Notify, () => ({ status: 'done', echo: true }))
    expect(gateway.call(KitExport.Notify, [NOTIFICATION, SECOND_ARGUMENT])).toEqual({ status: 'done', echo: true })
    expect(world.kitCalls).toEqual([{ name: KitExport.Notify, args: [NOTIFICATION, SECOND_ARGUMENT] }])
  })

  it('throws a clear error when the kit resource has no such export', () => {
    Object.defineProperty(globalThis, 'exports', { configurable: true, writable: true, value: { [KIT_RESOURCE]: {} } })
    expect(() => gateway.call(KitExport.Notify, [])).toThrow('No export notify in resource omk_ui')
  })

  it('lets the exception of a missing kit export reach sdk/core', () => {
    expect(() => gateway.call('version', [])).toThrow(/No such export version in resource omk_ui/)
  })
})

describe('onReply', () => {
  it('registers the reply export of the resource', () => {
    gateway.onReply(vi.fn())
    expect(world.exportRegistrations).toEqual([REPLY_EXPORT])
  })

  it('hands a reply from the kit to the listener and returns nothing', () => {
    const listener = vi.fn(() => 'ignored')
    gateway.onReply(listener)
    expect(world.replyAs(KIT_RESOURCE, REPLY)).toBeUndefined()
    expect(listener).toHaveBeenCalledExactlyOnceWith(REPLY)
    expect(world.lines).toEqual([])
  })

  it.each(FORGING_CALLERS.map((caller) => [caller]))('ignores a reply whose caller is %j', (caller) => {
    const listener = vi.fn()
    gateway.onReply(listener)
    expect(world.replyAs(caller, REPLY)).toBeUndefined()
    expect(listener).not.toHaveBeenCalled()
    expect(world.lines).toHaveLength(1)
  })

  it('prints one forgedCall line for a hundred forged replies in a minute, then one more after it', () => {
    gateway.onReply(vi.fn())
    for (let attempt = 0; attempt < FORGED_ATTEMPTS; attempt += 1) {
      world.replyAs(CHEATER, REPLY)
      world.advanceClock(ONE_LINE_PER_OPERATION_INTERVAL_MS / FORGED_ATTEMPTS - 1)
    }
    expect(world.lines).toEqual([forgedLine(REPLY_EXPORT, CHEATER)])
    world.advanceClock(FORGED_ATTEMPTS)
    world.replyAs(CHEATER, REPLY)
    expect(world.lines).toEqual([forgedLine(REPLY_EXPORT, CHEATER), forgedLine(REPLY_EXPORT, CHEATER)])
  })

  it('names a missing caller with a dash and neutralizes a hostile caller name', () => {
    gateway.onReply(vi.fn())
    world.replyAs(undefined, REPLY)
    world.advanceClock(ONE_LINE_PER_OPERATION_INTERVAL_MS)
    world.replyAs('^1evil\nline\u202Eright', REPLY)
    expect(world.lines).toEqual([forgedLine(REPLY_EXPORT, '-'), forgedLine(REPLY_EXPORT, '^ 1evil line right')])
  })
})

describe('onKitReady', () => {
  it('listens to the ready event of the kit', () => {
    const listener = vi.fn()
    gateway.onKitReady(listener)
    world.invokedBy(KIT_RESOURCE)
    world.emit(KIT_READY_EVENT)
    expect(listener).toHaveBeenCalledOnce()
  })

  it.each(FORGING_CALLERS.map((caller) => [caller]))('ignores a ready event whose caller is %j, with one line per minute', (caller) => {
    const listener = vi.fn()
    gateway.onKitReady(listener)
    world.invokedBy(caller)
    world.emit(KIT_READY_EVENT)
    world.emit(KIT_READY_EVENT)
    expect(listener).not.toHaveBeenCalled()
    expect(world.lines).toHaveLength(1)
  })
})

describe('onKitStopped', () => {
  it.each([[null], [undefined], ['']])('keeps a stop of the kit triggered by the engine, with no invoking resource (%s)', (engine) => {
    const listener = vi.fn()
    gateway.onKitStopped(listener)
    world.invokedBy(engine)
    world.emit(RESOURCE_STOP_EVENT, KIT_RESOURCE)
    expect(listener).toHaveBeenCalledOnce()
    expect(world.lines).toEqual([])
  })

  it.each([[CHEATER], [KIT_RESOURCE], ...OTHER_CASE_CALLERS.map((caller) => [caller])])('ignores a stop of the kit triggered from %s, with one line per minute naming it', (caller) => {
    const listener = vi.fn()
    gateway.onKitStopped(listener)
    world.invokedBy(caller)
    world.emit(RESOURCE_STOP_EVENT, KIT_RESOURCE)
    world.emit(RESOURCE_STOP_EVENT, KIT_RESOURCE)
    expect(listener).not.toHaveBeenCalled()
    expect(world.lines).toEqual([forgedLine(RESOURCE_STOP_EVENT, caller)])
  })

  it('trusts nothing when GetInvokingResource throws', () => {
    const failure = new Error('invoking native broke')
    const listener = vi.fn()
    gateway.onKitStopped(listener)
    world.invokingResourceThrows(failure)
    expect(() => world.emit(RESOURCE_STOP_EVENT, KIT_RESOURCE)).toThrow(failure)
    expect(listener).not.toHaveBeenCalled()
  })

  it.each([['another resource', 'garage'], ['a name that is not a string', { name: KIT_RESOURCE }], ['no name', undefined]])('ignores the stop of %s without a line, from the engine or from a resource', (_label, name) => {
    const listener = vi.fn()
    gateway.onKitStopped(listener)
    world.emit(RESOURCE_STOP_EVENT, name)
    world.invokedBy(CHEATER)
    world.emit(RESOURCE_STOP_EVENT, name)
    expect(listener).not.toHaveBeenCalled()
    expect(world.lines).toEqual([])
  })
})

describe('forged calls', () => {
  it('limit lines per event, not across events', () => {
    gateway.onReply(vi.fn())
    gateway.onKitReady(vi.fn())
    gateway.onKitStopped(vi.fn())
    world.replyAs(CHEATER, REPLY)
    world.emit(KIT_READY_EVENT)
    world.emit(RESOURCE_STOP_EVENT, KIT_RESOURCE)
    expect(world.lines).toEqual([forgedLine(REPLY_EXPORT, CHEATER), forgedLine(KIT_READY_EVENT, CHEATER), forgedLine(RESOURCE_STOP_EVENT, CHEATER)])
  })
})

describe('defer', () => {
  it('runs the task in a setImmediate', () => {
    const task = vi.fn()
    gateway.defer(task)
    expect(task).not.toHaveBeenCalled()
    expect(world.pendingImmediates()).toBe(1)
    world.runImmediates()
    expect(task).toHaveBeenCalledOnce()
  })
})

describe('warn', () => {
  it('prints one prefixed line with the kind and the detail', () => {
    gateway.warn({ kind: SdkWarningKind.UnknownTarget, detail: 'itemSelected:notes.list' })
    expect(world.lines).toEqual(['[omk_ui sdk] unknownTarget: itemSelected:notes.list'])
  })

  it('limits the version warning to one line per minute and leaves every other warning alone', () => {
    const versionWarning = { kind: SdkWarningKind.InvalidCallResult, detail: 'version' }
    gateway.warn(versionWarning)
    gateway.warn(versionWarning)
    gateway.warn({ kind: SdkWarningKind.InvalidCallResult, detail: 'callResult' })
    gateway.warn({ kind: SdkWarningKind.InvalidCallResult, detail: 'callResult' })
    world.advanceClock(ONE_LINE_PER_OPERATION_INTERVAL_MS)
    gateway.warn(versionWarning)
    expect(world.lines).toEqual([
      '[omk_ui sdk] invalidCallResult: version',
      '[omk_ui sdk] invalidCallResult: callResult',
      '[omk_ui sdk] invalidCallResult: callResult',
      '[omk_ui sdk] invalidCallResult: version',
    ])
  })

  it('neutralizes colour codes, line breaks, control and bidirectional characters in the detail', () => {
    gateway.warn({ kind: SdkWarningKind.InvalidReply, detail: '^1red^^9\nnext\r\u0007\u202Eevil\u2066\u200B\u2028end' })
    expect(world.lines).toEqual(['[omk_ui sdk] invalidReply: ^ 1red^^ 9 next   evil   end'])
  })

  it('bounds the detail to exactly 200 UTF-16 units', () => {
    gateway.warn({ kind: SdkWarningKind.InvalidReply, detail: 'x'.repeat(HUGE_DETAIL_LENGTH) })
    expect(printedDetail(world.lines[0])).toEqual(Array.from('x'.repeat(DETAIL_MAX_UNITS)))
  })

  it('counts UTF-16 units, so an emoji weighs two and one that straddles the cut leaves no half behind', () => {
    const filler = 'x'.repeat(DETAIL_MAX_UNITS - 1)
    const roomForOneEmoji = 'x'.repeat(DETAIL_MAX_UNITS - EMOJI.length)
    gateway.warn({ kind: SdkWarningKind.InvalidReply, detail: `${filler}${EMOJI}tail` })
    gateway.warn({ kind: SdkWarningKind.InvalidReply, detail: `${roomForOneEmoji}${EMOJI}tail` })
    expect(printedDetail(world.lines[0])).toEqual(Array.from(filler))
    expect(printedDetail(world.lines[1])).toEqual([...Array.from(roomForOneEmoji), EMOJI])
  })

  it('removes a lone surrogate half instead of replacing it with a space', () => {
    gateway.warn({ kind: SdkWarningKind.InvalidReply, detail: 'a\uD800b\uDC00c' })
    expect(world.lines).toEqual([`${invalidReplyPrefix}abc`])
  })

  it('removes a lone half before neutralising colour codes, so it cannot glue a code back together', () => {
    gateway.warn({ kind: SdkWarningKind.InvalidReply, detail: '^\uD8001red' })
    expect(world.lines).toEqual([`${invalidReplyPrefix}^ 1red`])
  })
})
