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

describe('valibot imports that would dodge the action guard', () => {
  const RESTRICTED_SYNTAX = 'no-restricted-syntax'
  const PROBE = 'src/sdk/core/probe.ts'
  const aliasedProbe = (alias: string): string => `import * as ${alias} from 'valibot'\nexport const Stack = ${alias}.string()\n`

  it.each([
    ['a named import of an action', `import { maxBytes } from 'valibot'\nexport const Limit = maxBytes\n`],
    ['a namespace import under another name', aliasedProbe('valibot')],
    ['a default import', `import valibot from 'valibot'\nexport const Stack = valibot.string()\n`],
    ['a re-export of everything', `export * from 'valibot'\n`],
    ['a namespace re-export', `export * as schemas from 'valibot'\n`],
    ['a named import of an action next to a type', `import { type GenericSchema, maxBytes } from 'valibot'\nexport const Limit: GenericSchema | typeof maxBytes = maxBytes\n`],
  ])('refuses %s', async (_label, source) => {
    const rule = await ruleOfConfig(PROBE, RESTRICTED_SYNTAX)
    expect(await ruleErrors(source, RESTRICTED_SYNTAX, rule, PROBE)).toBe(1)
  }, TYPED_LINT_TIMEOUT)

  it.each([
    ['the namespace import named v', aliasedProbe('v')],
    ['a type-only import', `import type { GenericSchema } from 'valibot'\nexport type Schema = GenericSchema\n`],
    ['a type specifier inside a named import', `import { type GenericSchema } from 'valibot'\nexport type Schema = GenericSchema\n`],
    ['an import of another package', `import { printable } from '@openmemorykit/core/shared'\nexport const Clean = printable\n`],
  ])('lets through %s', async (_label, source) => {
    const rule = await ruleOfConfig(PROBE, RESTRICTED_SYNTAX)
    expect(await ruleErrors(source, RESTRICTED_SYNTAX, rule, PROBE)).toBe(0)
  }, TYPED_LINT_TIMEOUT)
})
