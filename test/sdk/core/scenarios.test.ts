import { describe, expect, it } from 'vitest'
import { IdentifierSchema } from '@openmemorykit/ui/contract'
import { validateContract, ValidationStatus } from '@openmemorykit/ui/validation'
import { createCoreHost } from './scenario-host'
import { parseScenario, runScenario } from './scenario-runner'

const SCENARIO_TEXTS = import.meta.glob('../../../fixtures/sdk-scenarios/*.json', { eager: true, query: '?raw', import: 'default' })
const SCENARIO_FILES = Object.entries(SCENARIO_TEXTS).map(([path, text]) => ({ name: path.split('/').pop()?.replace(/\.json$/, '') ?? path, text }))

const COVERED_BY_THE_BRIEF = [
  'menu-select-and-change',
  'submenu-push',
  'close-by-player',
  'close-by-owner',
  'replaced-by-open-panel',
  'push-discarded',
  'open-eviction-nine',
  'form-rejected-then-accepted',
  'submit-fails',
  'submit-unreadable-result',
  'confirm-true',
  'confirm-false',
  'confirm-refused',
  'confirm-pending-while-other-replies-arrive',
  'radial-select-with-child',
  'radial-select-without-child',
  'prompt-completed',
  'prompt-replaced',
  'unknown-target-reply',
  'kit-stopped-closes-everything',
  'kit-stopped-settles-confirm-false',
  'kit-ready-without-stop-keeps-everything',
  'invalid-reply-unknown-kind',
  'invalid-reply-missing-identifier',
  'invalid-reply-wrong-field-type',
  'invalid-reply-fractional-submission-id',
]

const IDENTIFIER_KEY = /^(id|key|[a-z]+Id)$/
const IDENTIFIER_TABLE_KEYS = ['values', 'fieldErrors']
const TARGET_PATTERN = /^[a-z]+:(.+?)(#\d+)?$/
const TARGET_KEY = 'target'
const IDENTIFIER_ARGUMENT_CALLS = ['closePanel', 'removeRadialEntry', 'hidePrompt']

function isTable(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function identifiersIn(value: unknown, found: string[] = []): string[] {
  if (Array.isArray(value)) value.forEach((entry) => identifiersIn(entry, found))
  else if (isTable(value)) {
    Object.entries(value).forEach(([key, entry]) => {
      if (IDENTIFIER_KEY.test(key) && typeof entry === 'string') found.push(entry)
      if (IDENTIFIER_TABLE_KEYS.includes(key) && isTable(entry)) found.push(...Object.keys(entry))
      if (key === TARGET_KEY && typeof entry === 'string') found.push(TARGET_PATTERN.exec(entry)?.[1] ?? entry)
      identifiersIn(entry, found)
    })
  }
  return found
}

function identifierArgumentsIn(steps: readonly unknown[]): string[] {
  return steps.flatMap((step) => {
    if (!isTable(step) || typeof step['call'] !== 'string' || !Array.isArray(step['args'])) return []
    const args: readonly unknown[] = step['args']
    if (IDENTIFIER_ARGUMENT_CALLS.includes(step['call'])) return args.filter((arg): arg is string => typeof arg === 'string')
    return typeof args[1] === 'string' ? [args[1]] : []
  })
}

describe('shared scenarios on sdk/core', () => {
  it('ships every scenario the brief asks for, and every file is named after its scenario', () => {
    const names = SCENARIO_FILES.map((file) => file.name)
    expect(names).toEqual(expect.arrayContaining(COVERED_BY_THE_BRIEF))
    SCENARIO_FILES.forEach((file) => expect(parseScenario(file.text).name).toBe(file.name))
  })

  it.each(SCENARIO_FILES.map((file) => [file.name, file.text] as const))('%s', async (_name, text) => {
    await runScenario(parseScenario(text))
  })

  it('writes only identifiers that pass IdentifierSchema', () => {
    SCENARIO_FILES.forEach((file) => {
      const scenario = parseScenario(file.text)
      const identifiers = [...identifiersIn(scenario.steps), ...identifierArgumentsIn(scenario.steps)]
      expect(identifiers.length, file.name).toBeGreaterThan(0)
      identifiers.forEach((identifier) => expect(validateContract(IdentifierSchema, identifier).status, `${file.name}: ${identifier}`).toBe(ValidationStatus.Accepted))
    })
  })
})

describe('scenario runner', () => {
  const openMenu = { call: 'openMenu', args: [{ version: 1, kind: 'menu', id: 'main', title: 'Main', items: [{ kind: 'link', id: 'next', label: 'Next' }] }] }
  const select = { reply: { kind: 'itemSelected', panelId: 'main', itemId: 'next' } }
  const rightHandlers = { expectHandlers: [{ target: 'panel:main#1', handler: 'onSelect', args: ['next'] }] }

  function scenarioOf(...steps: readonly unknown[]): string {
    return JSON.stringify({ name: 'inline', steps })
  }

  it('passes when every expectation holds', async () => {
    await runScenario(parseScenario(scenarioOf(openMenu, select, { flush: true }, rightHandlers, { expectWarnings: [] })))
  })

  it.each([
    ['a wrong handler argument', { expectHandlers: [{ target: 'panel:main#1', handler: 'onSelect', args: ['other'] }] }],
    ['a missing handler call', { expectHandlers: [] }],
    ['a wrong kit call', { expectKitCalls: [{ name: 'closePanel', args: ['main'] }] }],
    ['a wrong warning', { expectWarnings: ['invalidReply'] }],
    ['a wrong result', { expectResult: { status: 'refused', errors: [] } }],
  ])('fails on %s', async (_label, expectation) => {
    await expect(runScenario(parseScenario(scenarioOf(openMenu, select, { flush: true }, expectation)))).rejects.toThrow()
  })

  it('fails when a forged reply reaches a handler', async () => {
    const forgingHost = (): ReturnType<typeof createCoreHost> => {
      const host = createCoreHost()
      return { ...host, forgedReply: host.reply }
    }
    await expect(runScenario(parseScenario(scenarioOf(openMenu, { forgedReply: select.reply }, { flush: true }, { expectHandlers: [] }, { expectWarnings: [] })), forgingHost)).rejects.toThrow('a forged reply was acted upon')
  })

  it('runs nothing before a flush', async () => {
    await expect(runScenario(parseScenario(scenarioOf(openMenu, select, rightHandlers)))).rejects.toThrow()
  })

  it('refuses an expectation on a confirm that is still pending', async () => {
    const confirm = { call: 'confirm', args: [{ version: 1, id: 'sure', title: 'Sure?', text: 'Really?', confirmLabel: 'Yes' }] }
    await expect(runScenario(parseScenario(scenarioOf(confirm, { expectResult: false })))).rejects.toThrow()
  })

  it.each([
    ['at the top', '{"name":"x","steps":[],"__proto__":{}}'],
    ['inside a step', '{"name":"x","steps":[{"reply":{"__proto__":{"polluted":true}}}]}'],
    ['inside a list', '{"name":"x","steps":[{"reply":[{"__proto__":1}]}]}'],
    ['as constructor', '{"name":"x","steps":[{"reply":{"constructor":1}}]}'],
  ])('refuses a reserved key %s', (_label, text) => {
    expect(() => parseScenario(text)).toThrow()
  })

  it('refuses an unknown step and an unknown key in a step', () => {
    expect(() => parseScenario(scenarioOf({ expecthandlers: [] }))).toThrow()
    expect(() => parseScenario(scenarioOf({ flush: true, extra: 1 }))).toThrow()
  })
})
