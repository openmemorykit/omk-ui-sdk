import * as v from 'valibot'
import { ContractVersion, KitQuery } from '../../contract'
import { readAnswer } from './kit-caller'
import type { KitGateway } from './kit-gateway'
import type { KitVersion } from './ui-client'

const KNOWN_CONTRACT_VERSIONS: readonly number[] = Object.values(ContractVersion)

function isKnownContractVersion(version: number): version is ContractVersion {
  return KNOWN_CONTRACT_VERSIONS.includes(version)
}

const ContractVersionListSchema = v.pipe(v.array(v.number()), v.transform((versions) => versions.filter(isKnownContractVersion)))
const SingleContractVersionOfKit030Schema = v.pipe(v.number(), v.transform((version) => [version].filter(isKnownContractVersion)))
const KitVersionSchema = v.object({ kit: v.string(), contract: v.union([ContractVersionListSchema, SingleContractVersionOfKit030Schema]) })

export function readKitVersion(gateway: KitGateway): KitVersion | null {
  return readAnswer(gateway, KitQuery.Version, [], KitVersionSchema, KitQuery.Version) ?? null
}
