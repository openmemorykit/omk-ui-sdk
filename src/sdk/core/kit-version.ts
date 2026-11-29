import * as v from 'valibot'
import { KitQuery } from '../../contract'
import { readAnswer } from './kit-caller'
import type { KitGateway } from './kit-gateway'
import type { KitVersion } from './ui-client'

const ContractVersionListSchema = v.array(v.number())
const SingleContractVersionOfKit030Schema = v.pipe(v.number(), v.transform((version) => [version]))
const KitVersionSchema = v.object({ kit: v.string(), contract: v.union([ContractVersionListSchema, SingleContractVersionOfKit030Schema]) })

export function readKitVersion(gateway: KitGateway): KitVersion | null {
  return readAnswer(gateway, KitQuery.Version, [], KitVersionSchema, KitQuery.Version) ?? null
}
