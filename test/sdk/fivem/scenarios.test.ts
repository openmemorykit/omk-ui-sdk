import { describe, expect, it } from 'vitest'
import { parseScenario, runScenario } from '../core/scenario-runner'
import { createFivemHost } from './fivem-scenario-host'

const SCENARIO_TEXTS = import.meta.glob('../../../fixtures/sdk-scenarios/*.json', { eager: true, query: '?raw', import: 'default' })
const SCENARIOS = Object.entries(SCENARIO_TEXTS).map(([path, text]) => ({ name: path.split('/').pop() ?? path, text }))
const FORGED_REPLY_STEP = '"forgedReply"'

describe('shared scenarios through createFivemGateway', () => {
  it.each(SCENARIOS)('$name', async ({ text }) => {
    await runScenario(parseScenario(text), createFivemHost)
  })

  it('plays at least one scenario in which a resource forges a reply', () => {
    const forging = SCENARIOS.filter(({ text }) => text.includes(FORGED_REPLY_STEP)).map(({ name }) => name)
    expect(forging).toContain('forged-reply-ignored.json')
  })
})
