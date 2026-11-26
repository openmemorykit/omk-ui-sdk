import { ERROR_PATH_MAX_LENGTH } from '../contract'

export const WILDCARD_STEP = '*'
const PATH_SEPARATOR = '.'

export type PathStep = string | number

export function boundedPath(path: string): string {
  return path.slice(0, ERROR_PATH_MAX_LENGTH)
}

export function joinPath(steps: readonly PathStep[]): string {
  return boundedPath(steps.map(String).join(PATH_SEPARATOR))
}

export function appendStep(path: string, step: PathStep): string {
  return path.length === 0 ? String(step) : `${path}${PATH_SEPARATOR}${step}`
}

export interface PathCollector {
  add(path: string): void
  isFull(): boolean
  paths(): readonly string[]
}

export function createPathCollector(limit: number): PathCollector {
  const collected = new Set<string>()
  return {
    add: (path) => {
      if (collected.size < limit) collected.add(path)
    },
    isFull: () => collected.size >= limit,
    paths: () => Array.from(collected),
  }
}
