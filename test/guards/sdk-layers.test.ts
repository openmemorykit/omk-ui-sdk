import { ESLint } from 'eslint'
import tseslint from 'typescript-eslint'
import { describe, expect, it } from 'vitest'

const TYPED_LINT_TIMEOUT = 30_000
const RESTRICTED_IMPORTS = 'no-restricted-imports'
const coreFile = 'src/sdk/core/ui-client-core.ts'
const coreProbe = 'src/sdk/core/layer-probe.ts'
const fivemProbe = 'src/sdk/fivem/layer-probe.ts'

const RULE_OFF = 'off'

async function restrictedImportsRuleFor(file: string): Promise<unknown> {
  const config = (await new ESLint().calculateConfigForFile(file)) as { rules?: Record<string, unknown> }
  return config.rules?.[RESTRICTED_IMPORTS] ?? RULE_OFF
}

async function restrictedImportErrors(source: string, rule: unknown, filePath: string): Promise<number> {
  const eslint = new ESLint({
    overrideConfigFile: true,
    overrideConfig: [{ files: ['**/*.ts'], languageOptions: { parser: tseslint.parser }, rules: { [RESTRICTED_IMPORTS]: rule as 'error' } }],
  })
  const [result] = await eslint.lintText(source, { filePath })
  return result?.messages.filter((message) => message.ruleId === RESTRICTED_IMPORTS).length ?? 0
}

describe('sdk layers', () => {
  it.each([
    ['../fivem'],
    ['../fivem/ui-client'],
    ['../fivem/fivem-gateway'],
    ['../../sdk/fivem/index'],
    ['@openmemorykit/ui/sdk'],
    ['@citizenfx/client'],
  ])('refuses an import of %s from sdk/core', async (target) => {
    const rule = await restrictedImportsRuleFor(coreFile)
    expect(await restrictedImportErrors(`import { createUiClient } from '${target}'\n`, rule, coreProbe)).toBe(1)
  }, TYPED_LINT_TIMEOUT)

  it.each([['./kit-gateway'], ['../../contract'], ['../../validation']])('lets sdk/core import %s', async (target) => {
    const rule = await restrictedImportsRuleFor(coreFile)
    expect(await restrictedImportErrors(`import { value } from '${target}'\n`, rule, coreProbe)).toBe(0)
  }, TYPED_LINT_TIMEOUT)

  it('lets sdk/fivem import sdk/core', async () => {
    const rule = await restrictedImportsRuleFor('src/sdk/fivem/ui-client.ts')
    expect(await restrictedImportErrors(`import { createUiClientCore } from '../core'\n`, rule, fivemProbe)).toBe(0)
  }, TYPED_LINT_TIMEOUT)
})
