import { MAX_REPORTED_ERRORS } from '../contract'
import { appendStep, boundedPath, createPathCollector, WILDCARD_STEP } from './field-paths'
import { ROOT_PATH } from './payload-limits'

interface Pair {
  readonly input: unknown
  readonly output: unknown
  readonly path: string
}

type Table = Readonly<Record<string, unknown>>

const FIRST_LUA_INDEX = 1

function isTable(value: unknown): value is Table {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isWalkable(value: unknown): boolean {
  return typeof value === 'object' && value !== null
}

function hasOwnKey(target: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(target, key)
}

function inputItemAt(input: unknown, index: number): unknown {
  if (Array.isArray(input)) return (input as readonly unknown[])[index]
  return isTable(input) ? input[String(index + FIRST_LUA_INDEX)] : undefined
}

export function findUnknownFields(input: unknown, output: unknown): readonly string[] {
  const unknownFields = createPathCollector(MAX_REPORTED_ERRORS)
  const queue: Pair[] = [{ input, output, path: ROOT_PATH }]
  for (let head = 0; head < queue.length && !unknownFields.isFull(); head += 1) {
    const current = queue[head] as Pair
    if (Array.isArray(current.output)) {
      const itemPath = appendStep(current.path, WILDCARD_STEP)
      const items = current.output as readonly unknown[]
      items.forEach((item, index) => {
        if (isWalkable(item)) queue.push({ input: inputItemAt(current.input, index), output: item, path: itemPath })
      })
    } else if (isTable(current.input) && isTable(current.output)) {
      for (const key of Object.keys(current.input)) {
        const path = appendStep(current.path, key)
        if (!hasOwnKey(current.output, key)) unknownFields.add(boundedPath(path))
        else if (isWalkable(current.output[key])) queue.push({ input: current.input[key], output: current.output[key], path })
      }
    }
  }
  return unknownFields.paths()
}
