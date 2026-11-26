import * as v from 'valibot'
import { ContractVersion, IconName, ItemKind, PanelKind } from '@openmemorykit/ui/contract'

export function issuesOf(schema: v.GenericSchema, input: unknown): readonly string[] {
  const result = v.safeParse(schema, input)
  if (result.success) return []
  return result.issues.map((issue) => `${(issue.path ?? []).map((step) => String(step.key)).join('.')}: ${issue.message}`)
}

export function link(id: string, overrides: Readonly<Record<string, unknown>> = {}): Record<string, unknown> {
  return { kind: ItemKind.Link, id, label: `Link ${id}`, ...overrides }
}

export function menu(items: unknown, overrides: Readonly<Record<string, unknown>> = {}): Record<string, unknown> {
  return { version: ContractVersion.V1, kind: PanelKind.Menu, id: 'main', title: 'Main', items, ...overrides }
}

export function form(items: unknown, overrides: Readonly<Record<string, unknown>> = {}): Record<string, unknown> {
  return { version: ContractVersion.V1, kind: PanelKind.Form, id: 'add', title: 'Add', submitLabel: 'Send', items, ...overrides }
}

export function textField(overrides: Readonly<Record<string, unknown>> = {}): Record<string, unknown> {
  return { kind: ItemKind.Text, id: 'name', label: 'Name', value: '', maxLength: 20, ...overrides }
}

export function cycle(overrides: Readonly<Record<string, unknown>> = {}): Record<string, unknown> {
  return { kind: ItemKind.Cycle, id: 'mode', label: 'Mode', options: [{ id: 'low', label: 'Low' }, { id: 'high', label: 'High' }], value: 'low', ...overrides }
}

export function leaf(id: string, overrides: Readonly<Record<string, unknown>> = {}): Record<string, unknown> {
  return { id, label: id, description: `About ${id}`, icon: IconName.User, ...overrides }
}

export function nested(depth: number, key: string): unknown {
  return Array.from({ length: depth }).reduce<unknown>((inner) => ({ [key]: inner }), {})
}

export function countFrom(count: number): readonly number[] {
  return Array.from({ length: count }, (_unused, index) => index)
}

export function timeIt(task: () => void, passes: number): number {
  task()
  const start = performance.now()
  countFrom(passes).forEach(task)
  return (performance.now() - start) / passes
}

export function issueTypesOf(schema: v.GenericSchema, input: unknown): readonly string[] {
  const result = v.safeParse(schema, input)
  if (result.success) return []
  return result.issues.map((issue) => `${(issue.path ?? []).map((step) => String(step.key)).join('.')}: ${issue.type}`)
}
