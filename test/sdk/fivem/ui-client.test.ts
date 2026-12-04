import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ONE_LINE_PER_OPERATION_INTERVAL_MS } from '@openmemorykit/core/shared'
import {
  CallStatus,
  CloseReason,
  ContractVersion,
  IconName,
  ItemKind,
  KIT_READY_EVENT,
  KIT_RESOURCE,
  KitExport,
  NotificationTone,
  PanelKind,
  REPLY_EXPORT,
  ReplyKind,
  type MenuPanel,
  type RadialEntry,
} from '@openmemorykit/ui/contract'
import { createUiClient } from '@openmemorykit/ui/sdk'
import { createFivemWorld, RESOURCE_STOP_EVENT, type FivemWorld } from './fivem-world'

const CHEATER = 'cheater'
const FORGED_ATTEMPTS = 100
const KIT_VERSION_EXPORT = 'version'
const POLLS = 100
const VERSION_WARNING = '[omk_ui sdk] invalidCallResult: version'
const LIST: MenuPanel = { version: ContractVersion.V1, kind: PanelKind.Menu, id: 'notes.list', title: 'Notes', items: [{ kind: ItemKind.Link, id: 'notes.first', label: 'First' }] }
const ENTRY: RadialEntry = { version: ContractVersion.V1, id: 'notes.main', label: 'Notes', description: 'Your notes', icon: IconName.Settings }
const SELECTED = { kind: ReplyKind.ItemSelected, panelId: LIST.id, itemId: 'notes.first' }

let world: FivemWorld

beforeEach(() => {
  world = createFivemWorld()
})

afterEach(() => world.restore())

const radialRegistrations = (): number => world.kitCalls.filter((call) => call.name === KitExport.AddRadialEntry).length

describe('createUiClient', () => {
  it('sends a call to the kit export with its arguments and returns the kit result', () => {
    world.kitAnswers(KitExport.OpenPanel, () => ({ status: CallStatus.Done }))
    expect(createUiClient().openMenu(LIST, {})).toEqual({ status: CallStatus.Done })
    expect(world.kitCalls).toEqual([{ name: KitExport.OpenPanel, args: [LIST] }])
  })

  it('returns Refused when the kit export throws', () => {
    const client = createUiClient()
    world.kitAnswers(KitExport.Notify, () => {
      throw new Error('No such export notify in resource omk_ui')
    })
    expect(client.notify({ version: ContractVersion.V1, tone: NotificationTone.Success, title: 'Hi' }).status).toBe(CallStatus.Refused)
    expect(world.lines).toEqual(['[omk_ui sdk] invalidCallResult: callResult'])
  })

  it('queues a reply from the kit and runs the handler only after setImmediate', () => {
    const selected = vi.fn()
    createUiClient().openMenu(LIST, { onSelect: selected })
    expect(world.replyAs(KIT_RESOURCE, SELECTED)).toBeUndefined()
    expect(selected).not.toHaveBeenCalled()
    world.runImmediates()
    expect(selected).toHaveBeenCalledExactlyOnceWith('notes.first')
  })

  it('ignores replies forged by another resource, with one line for a hundred in a minute', () => {
    const selected = vi.fn()
    createUiClient().openMenu(LIST, { onSelect: selected })
    for (let attempt = 0; attempt < FORGED_ATTEMPTS; attempt += 1) {
      expect(world.replyAs(CHEATER, SELECTED)).toBeUndefined()
      world.advanceClock(ONE_LINE_PER_OPERATION_INTERVAL_MS / FORGED_ATTEMPTS - 1)
    }
    world.runImmediates()
    expect(selected).not.toHaveBeenCalled()
    expect(world.pendingImmediates()).toBe(0)
    expect(world.lines).toEqual([`[omk_ui sdk] forgedCall: ${REPLY_EXPORT} from ${CHEATER}`])
  })

  it('ignores a forged ready event', () => {
    createUiClient().addRadialEntry(ENTRY, vi.fn())
    world.invokedBy(CHEATER)
    world.emit(KIT_READY_EVENT)
    expect(radialRegistrations()).toBe(1)
  })

  it('ignores a stop of the kit triggered by another resource', () => {
    const closed = vi.fn()
    createUiClient().openMenu(LIST, { onClose: closed })
    world.invokedBy(CHEATER)
    world.emit(RESOURCE_STOP_EVENT, KIT_RESOURCE)
    world.runImmediates()
    expect(closed).not.toHaveBeenCalled()
  })

  it('closes every panel with kitStopped when the engine stops the kit, with no invoking resource', () => {
    const closed = vi.fn()
    createUiClient().openMenu(LIST, { onClose: closed })
    world.invokedBy(null)
    world.emit(RESOURCE_STOP_EVENT, KIT_RESOURCE)
    world.runImmediates()
    expect(closed).toHaveBeenCalledExactlyOnceWith(CloseReason.KitStopped)
  })

  it('keeps panels and registers radial entries again on ready without a stop', () => {
    const closed = vi.fn()
    const selected = vi.fn()
    const client = createUiClient()
    client.openMenu(LIST, { onSelect: selected, onClose: closed })
    client.addRadialEntry(ENTRY, vi.fn())
    world.invokedBy(KIT_RESOURCE)
    world.emit(KIT_READY_EVENT)
    world.runImmediates()
    expect(world.kitCalls.filter((call) => call.name === KitExport.AddRadialEntry)).toEqual([
      { name: KitExport.AddRadialEntry, args: [ENTRY] },
      { name: KitExport.AddRadialEntry, args: [ENTRY] },
    ])
    expect(closed).not.toHaveBeenCalled()
    world.replyAs(KIT_RESOURCE, SELECTED)
    world.runImmediates()
    expect(selected).toHaveBeenCalledOnce()
  })

  it('returns the same client on a second call and registers the reply export once', () => {
    const first = createUiClient()
    expect(createUiClient()).toBe(first)
    expect(world.exportRegistrations).toEqual([REPLY_EXPORT])
  })

  it('returns the version answered by the kit', () => {
    world.kitAnswers(KIT_VERSION_EXPORT, () => ({ kit: '0.4.0', contract: [ContractVersion.V1] }))
    expect(createUiClient().version()).toEqual({ kit: '0.4.0', contract: [ContractVersion.V1] })
  })

  it('returns null as version when the kit export throws', () => {
    expect(createUiClient().version()).toBeNull()
  })

  it('prints one warning per minute at most to a resource polling version while the kit is away', () => {
    const client = createUiClient()
    for (let poll = 0; poll < POLLS; poll += 1) {
      expect(client.version()).toBeNull()
      world.advanceClock(ONE_LINE_PER_OPERATION_INTERVAL_MS / POLLS - 1)
    }
    expect(world.lines).toEqual([VERSION_WARNING])
    world.advanceClock(POLLS)
    client.version()
    expect(world.lines).toEqual([VERSION_WARNING, VERSION_WARNING])
  })
})
