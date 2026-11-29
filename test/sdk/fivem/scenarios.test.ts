import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseScenario, runScenario } from '../core/scenario-runner'
import { createFivemHost } from './fivem-scenario-host'

const SCENARIOS_DIRECTORY = 'fixtures/sdk-scenarios'
const FORGED_REPLY_STEP = '"forgedReply"'
const SCENARIO_NAMES = readdirSync(SCENARIOS_DIRECTORY).filter((file) => file.endsWith('.json'))

describe('shared scenarios through createFivemGateway', () => {
  it.each(SCENARIO_NAMES)('%s', async (file) => {
    await runScenario(parseScenario(readFileSync(`${SCENARIOS_DIRECTORY}/${file}`, 'utf8')), createFivemHost)
  })

  it('plays at least one scenario in which a resource forges a reply', () => {
    const forging = SCENARIO_NAMES.filter((file) => readFileSync(`${SCENARIOS_DIRECTORY}/${file}`, 'utf8').includes(FORGED_REPLY_STEP))
    expect(forging).toContain('forged-reply-ignored.json')
  })
})
