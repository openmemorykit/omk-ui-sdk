import * as v from 'valibot'
import { IdentifierSchema, isTable, RESERVED_NAMES } from './identifiers'
import { ContractErrorCode } from './vocabularies'

const CANONICAL_INTEGER = /^(0|-?[1-9][0-9]*)$/

type Table = Readonly<Record<string, unknown>>
type Step = string | number

function isContiguous(table: Table, count: number): boolean {
  return Array.from({ length: count }, (_unused, index) => String(index + 1)).every((key) => Object.prototype.hasOwnProperty.call(table, key))
}

function tableToList(table: Table): readonly unknown[] | ContractErrorCode {
  const keys = Object.keys(table)
  if (keys.length === 0) return []
  if (!keys.every((key) => CANONICAL_INTEGER.test(key))) return ContractErrorCode.WrongType
  if (!isContiguous(table, keys.length)) return ContractErrorCode.SparseList
  return Array.from({ length: keys.length }, (_unused, index) => table[String(index + 1)])
}

function toList(input: unknown): readonly unknown[] | ContractErrorCode {
  if (Array.isArray(input)) return input as readonly unknown[]
  return isTable(input) ? tableToList(input) : ContractErrorCode.WrongType
}

export function listOf<Item extends v.GenericSchema>(item: Item, maxItems: number): v.GenericSchema<unknown, readonly v.InferOutput<Item>[]> {
  return v.pipe(
    v.unknown(),
    v.rawTransform(({ dataset, addIssue, NEVER }) => {
      const list = toList(dataset.value)
      if (typeof list !== 'string') return list
      addIssue({ message: list })
      return NEVER
    }),
    v.maxLength(maxItems, ContractErrorCode.TooMany),
    v.array(item, ContractErrorCode.WrongType),
  )
}

function recordRejection(input: unknown, maxEntries: number): ContractErrorCode | undefined {
  if (Array.isArray(input)) return input.length === 0 ? undefined : ContractErrorCode.WrongType
  return isTable(input) && Object.keys(input).length > maxEntries ? ContractErrorCode.TooMany : undefined
}

export function recordOf<Value extends v.GenericSchema>(value: Value, maxEntries: number): v.GenericSchema<unknown, Readonly<Record<string, v.InferOutput<Value>>>> {
  return v.pipe(
    v.unknown(),
    v.rawTransform(({ dataset, addIssue, NEVER }) => {
      const reserved = isTable(dataset.value) ? RESERVED_NAMES.find((name) => Object.prototype.hasOwnProperty.call(dataset.value, name)) : undefined
      if (reserved !== undefined) {
        addIssue({ message: ContractErrorCode.BadIdentifier, path: issuePath(dataset.value, [reserved]) })
        return NEVER
      }
      const rejection = recordRejection(dataset.value, maxEntries)
      if (rejection !== undefined) {
        addIssue({ message: rejection })
        return NEVER
      }
      return Array.isArray(dataset.value) ? {} : dataset.value
    }),
    v.record(IdentifierSchema, value, ContractErrorCode.WrongType),
  )
}

function pathItem(container: unknown, key: Step): v.IssuePathItem {
  const value: unknown = (container as Record<Step, unknown>)[key]
  if (Array.isArray(container)) return { type: 'array', origin: 'value', input: container as unknown[], key: Number(key), value }
  return { type: 'object', origin: 'value', input: container as Record<string, unknown>, key: String(key), value }
}

export function issuePath(root: unknown, keys: readonly Step[]): [v.IssuePathItem, ...v.IssuePathItem[]] {
  const items = keys.map((key, depth) => pathItem(keys.slice(0, depth).reduce<unknown>((current, step) => (current as Record<Step, unknown>)[step], root), key))
  return items as [v.IssuePathItem, ...v.IssuePathItem[]]
}

export function identifiedListOf<Item extends v.GenericSchema<unknown, { readonly id: string }>>(
  item: Item,
  maxItems: number,
): v.GenericSchema<unknown, readonly v.InferOutput<Item>[]> {
  const list = listOf(item, maxItems) as v.GenericSchema<unknown, readonly { readonly id: string }[]>
  return v.pipe(
    list,
    v.rawCheck(({ dataset, addIssue }) => {
      if (!dataset.typed) return
      const seen = new Set<string>()
      dataset.value.forEach((entry, index) => {
        if (seen.has(entry.id)) addIssue({ message: ContractErrorCode.DuplicateId, path: issuePath(dataset.value, [index]) })
        seen.add(entry.id)
      })
    }),
  )
}
