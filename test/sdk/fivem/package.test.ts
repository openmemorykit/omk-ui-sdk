import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as sdk from '@openmemorykit/ui/sdk'
import manifest from '../../../package.json'

const PACK_TIMEOUT = 60_000
const FIXTURES_DIRECTORY = 'fixtures'

interface PackedFile {
  readonly path: string
}

function packedPaths(): readonly string[] {
  const output = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { encoding: 'utf8' })
  const [packed] = JSON.parse(output) as readonly { readonly files: readonly PackedFile[] }[]
  return packed?.files.map((file) => file.path) ?? []
}

describe('package entry ./sdk', () => {
  it('resolves @openmemorykit/ui/sdk to the FiveM client and everything sdk/core exports', () => {
    expect(manifest.exports['./sdk']).toBe('./src/sdk/index.ts')
    expect(typeof sdk.createUiClient).toBe('function')
    expect(typeof sdk.createFivemGateway).toBe('function')
    expect(typeof sdk.createUiClientCore).toBe('function')
  })

  it('has no files field, so the git package keeps every folder', () => {
    expect(manifest).not.toHaveProperty('files')
  })

  it('packs the TS sources, and the fixtures once they exist', () => {
    const paths = packedPaths()
    expect(paths).toEqual(expect.arrayContaining(['src/sdk/index.ts', 'src/sdk/fivem/index.ts', 'src/sdk/core/index.ts', 'src/contract/index.ts']))
    if (existsSync(FIXTURES_DIRECTORY)) expect(paths.some((path) => path.startsWith(`${FIXTURES_DIRECTORY}/`))).toBe(true)
  }, PACK_TIMEOUT)
})
