import typescript from 'typescript'
import { describe, expect, it } from 'vitest'
import pureConfig from '../../tsconfig.pure.json'
import sdkConfig from '../../tsconfig.sdk.json'
import testSdkConfig from '../../tsconfig.test.sdk.json'
import testConfig from '../../tsconfig.test.json'

const PROGRAM_TIMEOUT = 30_000
const CANNOT_FIND_NAME = 2304
const CITIZENFX_CLIENT = '@citizenfx/client'

function probeDiagnostics(configFile: string, probeFile: string, source: string): readonly number[] {
  const parsed = typescript.getParsedCommandLineOfConfigFile(configFile, {}, { ...typescript.sys, onUnRecoverableConfigFileDiagnostic: () => undefined })
  if (parsed === undefined) throw new Error(`Cannot read ${configFile}`)
  const probePath = typescript.sys.resolvePath(probeFile)
  const host = typescript.createCompilerHost(parsed.options)
  const readSourceFile = host.getSourceFile.bind(host)
  const fileExists = host.fileExists.bind(host)
  host.getSourceFile = (fileName, languageVersion, ...rest) =>
    fileName === probePath ? typescript.createSourceFile(fileName, source, languageVersion) : readSourceFile(fileName, languageVersion, ...rest)
  host.fileExists = (fileName) => fileName === probePath || fileExists(fileName)
  const program = typescript.createProgram({ rootNames: [...parsed.fileNames, probePath], options: parsed.options, host })
  return program.getSemanticDiagnostics(program.getSourceFile(probePath)).map((diagnostic) => diagnostic.code)
}

const GLOBALS_ABSENT_FROM_THE_GAME_CLIENT = [
  ['structuredClone', 'export const copy = structuredClone({})\n'],
  ['performance.now', 'export const now = performance.now()\n'],
  ['queueMicrotask', 'queueMicrotask(() => undefined)\n'],
]

describe('sdk programs', () => {
  it('keeps sdk/core in the pure program, without any runtime types', () => {
    expect(pureConfig.include).toContain('src/sdk/core')
    expect(pureConfig.compilerOptions.types).toEqual([])
  })

  it('compiles sdk/fivem and the ./sdk entry on ES2020 with the FiveM client types only', () => {
    expect(sdkConfig.include).toEqual(['src/sdk/fivem', 'src/sdk/index.ts'])
    expect(sdkConfig.compilerOptions).toEqual({ lib: ['ES2020'], types: [CITIZENFX_CLIENT] })
  })

  it('tests sdk/fivem in its own program, outside the test program of the pure code', () => {
    expect(testSdkConfig.extends).toBe('./tsconfig.sdk.json')
    expect(testSdkConfig.include).toContain('test/sdk/fivem')
    expect(testConfig.exclude).toContain('test/sdk/fivem/**')
  })

  it('refuses a global native in sdk/core', () => {
    expect(probeDiagnostics('tsconfig.pure.json', 'src/sdk/core/native-probe.ts', 'export const caller = GetInvokingResource()\n')).toEqual([CANNOT_FIND_NAME])
  }, PROGRAM_TIMEOUT)

  it('accepts a global native in sdk/fivem', () => {
    expect(probeDiagnostics('tsconfig.sdk.json', 'src/sdk/fivem/native-probe.ts', 'export const caller = GetInvokingResource()\n')).toEqual([])
  }, PROGRAM_TIMEOUT)

  it.each(GLOBALS_ABSENT_FROM_THE_GAME_CLIENT)('refuses %s, absent from the V8 of the game client, in sdk/fivem', (_label, source) => {
    expect(probeDiagnostics('tsconfig.sdk.json', 'src/sdk/fivem/runtime-probe.ts', source)).toEqual([CANNOT_FIND_NAME])
  }, PROGRAM_TIMEOUT)

  it.each(GLOBALS_ABSENT_FROM_THE_GAME_CLIENT)('refuses %s, absent from the V8 of the game client, in sdk/core', (_label, source) => {
    expect(probeDiagnostics('tsconfig.pure.json', 'src/sdk/core/runtime-probe.ts', source)).toEqual([CANNOT_FIND_NAME])
  }, PROGRAM_TIMEOUT)
})
