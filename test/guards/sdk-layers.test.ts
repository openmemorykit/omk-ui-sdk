import { describe, expect, it } from 'vitest'
import { ruleErrors, ruleOfConfig } from './rule-probe'

const TYPED_LINT_TIMEOUT = 30_000
const RESTRICTED_IMPORTS = 'no-restricted-imports'
const coreFile = 'src/sdk/core/ui-client-core.ts'
const coreProbe = 'src/sdk/core/layer-probe.ts'
const fivemProbe = 'src/sdk/fivem/layer-probe.ts'

const restrictedImportsRuleFor = (file: string): Promise<unknown> => ruleOfConfig(file, RESTRICTED_IMPORTS)
const restrictedImportErrors = (source: string, rule: unknown, filePath: string): Promise<number> => ruleErrors(source, RESTRICTED_IMPORTS, rule, filePath)

describe('sdk layers', () => {
  it.each([
    ['..'],
    ['../index'],
    ['../../sdk'],
    ['../../sdk/index'],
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
