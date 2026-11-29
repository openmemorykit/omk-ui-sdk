import { describe, expect, it } from 'vitest'
import { ruleErrors, ruleOfConfig } from './rule-probe'

const TYPED_LINT_TIMEOUT = 30_000
const RESTRICTED_PROPERTIES = 'no-restricted-properties'
const BYTE_ACTIONS = ['bytes', 'minBytes', 'maxBytes', 'notBytes']
const SEGMENTER_ACTIONS = ['graphemes', 'minGraphemes', 'maxGraphemes', 'notGraphemes', 'words', 'minWords', 'maxWords', 'notWords']
const SOURCE_FOLDERS = ['src/contract', 'src/validation', 'src/sdk/core', 'src/sdk/fivem']
const ACTION_ARGUMENT = 8

const probeOf = (action: string): string => `import * as v from 'valibot'\nexport const Stack = v.pipe(v.string(), v.${action}(${ACTION_ARGUMENT}))\n`

describe('valibot actions the game client cannot run', () => {
  it.each(SOURCE_FOLDERS.flatMap((folder) => [...BYTE_ACTIONS, ...SEGMENTER_ACTIONS].map((action) => [folder, action] as const)))(
    'refuses in %s the action v.%s',
    async (folder, action) => {
      const rule = await ruleOfConfig(`${folder}/probe.ts`, RESTRICTED_PROPERTIES)
      expect(await ruleErrors(probeOf(action), RESTRICTED_PROPERTIES, rule, `${folder}/probe.ts`)).toBe(1)
    },
    TYPED_LINT_TIMEOUT,
  )

  it.each(SOURCE_FOLDERS)('lets %s count with v.maxLength', async (folder) => {
    const rule = await ruleOfConfig(`${folder}/probe.ts`, RESTRICTED_PROPERTIES)
    expect(await ruleErrors(probeOf('maxLength'), RESTRICTED_PROPERTIES, rule, `${folder}/probe.ts`)).toBe(0)
  }, TYPED_LINT_TIMEOUT)
})
