import { describe, expect, expectTypeOf, it } from 'vitest'
import { ContractVersion } from '@openmemorykit/ui/contract'
import { SdkWarningKind, type KitVersion } from '@openmemorykit/ui/sdk/core'
import { readKitVersion } from '../../../src/sdk/core/kit-version'
import { createFakeGateway, setup } from './fake-gateway'

const KIT_VERSION_EXPORT = 'version'
const KIT_VERSION = { kit: '0.4.0', contract: [1] }

describe('version', () => {
  it('asks the kit export version without arguments and returns its answer', () => {
    const { gateway, client } = setup()
    gateway.answerWith(KIT_VERSION_EXPORT, () => KIT_VERSION)
    const version: KitVersion | null = client.version()
    expect(version).toEqual(KIT_VERSION)
    expect(gateway.calls).toEqual([{ name: KIT_VERSION_EXPORT, args: [] }])
    expect(gateway.warnings).toEqual([])
  })

  it('drops fields a newer kit adds to its answer', () => {
    const { gateway, client } = setup()
    gateway.answerWith(KIT_VERSION_EXPORT, () => ({ ...KIT_VERSION, build: 'next' }))
    expect(client.version()).toEqual(KIT_VERSION)
  })

  it('reads the single contract number answered by kit 0.3.0 as a list of one version', () => {
    const { gateway, client } = setup()
    gateway.answerWith(KIT_VERSION_EXPORT, () => ({ kit: '0.3.0', contract: 1 }))
    expect(client.version()).toEqual({ kit: '0.3.0', contract: [1] })
    expect(gateway.warnings).toEqual([])
  })

  it('is typed by the typecheck: the contract versions are the ones the kit renders', () => {
    expectTypeOf<KitVersion['contract']>().toEqualTypeOf<readonly ContractVersion[]>()
  })

  it('keeps only the contract versions this SDK knows when a newer kit answers more', () => {
    const { gateway, client } = setup()
    const unknownVersion = Math.max(...Object.values(ContractVersion)) + 1
    gateway.answerWith(KIT_VERSION_EXPORT, () => ({ kit: '9.0.0', contract: [ContractVersion.V1, unknownVersion] }))
    expect(client.version()).toEqual({ kit: '9.0.0', contract: [ContractVersion.V1] })
    gateway.answerWith(KIT_VERSION_EXPORT, () => ({ kit: '9.0.0', contract: unknownVersion }))
    expect(client.version()).toEqual({ kit: '9.0.0', contract: [] })
    expect(gateway.warnings).toEqual([])
  })

  it('returns null and warns when the export throws', () => {
    const { gateway, client } = setup()
    gateway.answerWith(KIT_VERSION_EXPORT, () => {
      throw new Error('No such export version in resource omk_ui')
    })
    expect(client.version()).toBeNull()
    expect(gateway.warnings).toEqual([{ kind: SdkWarningKind.InvalidCallResult, detail: KIT_VERSION_EXPORT }])
  })

  it.each([
    ['nothing', undefined],
    ['a kit version that is not a string', { kit: 4, contract: [1] }],
    ['a contract list with a non number', { kit: '0.4.0', contract: ['1'] }],
  ])('returns null and warns when the kit answers %s', (_label, answer) => {
    const { gateway, client } = setup()
    gateway.answerWith(KIT_VERSION_EXPORT, () => answer)
    expect(client.version()).toBeNull()
    expect(gateway.warnings.map((warning) => warning.kind)).toEqual([SdkWarningKind.InvalidCallResult])
  })

  it('reads the version through the same guarded call as every other kit call', () => {
    const gateway = createFakeGateway()
    gateway.answerWith(KIT_VERSION_EXPORT, () => KIT_VERSION)
    expect(readKitVersion(gateway)).toEqual(KIT_VERSION)
    gateway.answerWith(KIT_VERSION_EXPORT, () => 'garbage')
    expect(readKitVersion(gateway)).toBeNull()
    expect(gateway.warnings).toEqual([{ kind: SdkWarningKind.InvalidCallResult, detail: KIT_VERSION_EXPORT }])
  })
})
