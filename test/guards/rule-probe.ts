import { ESLint } from 'eslint'
import tseslint from 'typescript-eslint'

const RULE_OFF = 'off'

export async function ruleOfConfig(file: string, ruleId: string): Promise<unknown> {
  const config = (await new ESLint().calculateConfigForFile(file)) as { rules?: Record<string, unknown> }
  return config.rules?.[ruleId] ?? RULE_OFF
}

export async function ruleErrors(source: string, ruleId: string, rule: unknown, filePath: string): Promise<number> {
  const eslint = new ESLint({
    overrideConfigFile: true,
    overrideConfig: [{ files: ['**/*.ts'], languageOptions: { parser: tseslint.parser }, rules: { [ruleId]: rule as 'error' } }],
  })
  const [result] = await eslint.lintText(source, { filePath })
  return result?.messages.filter((message) => message.ruleId === ruleId).length ?? 0
}
