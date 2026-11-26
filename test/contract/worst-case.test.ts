import * as v from 'valibot'
import { describe, expect, it } from 'vitest'
import {
  CallResultSchema,
  CallStatus,
  ContractErrorCode,
  FormPanelSchema,
  ItemKind,
  LABEL_MAX_LENGTH,
  MAX_REPORTED_ERRORS,
  PANEL_MAX_ITEMS,
  PanelSchema,
  RadialEntrySchema,
  TEXT_MAX_LENGTH,
  VALUE_MAX_LENGTH,
} from '@openmemorykit/ui/contract'
import { countFrom, issuesOf, leaf, link, menu, nested, timeIt } from './helpers'

const HUGE_COUNT = 87_000
const DEEP_LEVELS = 100_000
const FAST_BUDGET_MS = 50
const LINK_PASS_BUDGET_MS = 5
const LINK_PASSES = 50
const ERROR_COUNT = 1_000_000
const ISSUES_PER_INVALID_ITEM = 2

function timed(task: () => void): number {
  const start = performance.now()
  task()
  return performance.now() - start
}

function maximalLink(index: number): Record<string, unknown> {
  return link(`link-${index}`, { label: 'x'.repeat(LABEL_MAX_LENGTH), value: 'x'.repeat(VALUE_MAX_LENGTH), description: 'x'.repeat(TEXT_MAX_LENGTH) })
}

describe('worst cases', () => {
  it('gives a single issue for an item of unknown kind', () => {
    expect(issuesOf(PanelSchema, menu([{ kind: 'foo', id: 'a', label: 'a', rules: nested(DEEP_LEVELS, 'child') }]))).toEqual(['items.0.kind: unknownValue'])
  })

  it('refuses 87 000 empty objects as items with a single tooMany issue, fast', () => {
    const panel = menu(countFrom(HUGE_COUNT).map(() => ({})))
    v.safeParse(PanelSchema, panel)
    let issues: readonly string[] = []
    const duration = timed(() => {
      issues = issuesOf(PanelSchema, panel)
    })
    expect(issues).toEqual(['items: tooMany'])
    expect(duration).toBeLessThan(FAST_BUDGET_MS)
  })

  it('refuses 87 000 keyed items as tooMany without touching the elements', () => {
    const table = Object.fromEntries(countFrom(HUGE_COUNT).map((index) => [String(index + 1), {}]))
    expect(issuesOf(FormPanelSchema, { ...menu(table), kind: 'form', submitLabel: 'x' })).toEqual(['items: tooMany'])
  })

  it('refuses 1 000 invalid items fast', () => {
    const panel = menu(countFrom(PANEL_MAX_ITEMS).map((index) => ({ kind: ItemKind.Link, id: `Bad ${index}`, label: 'x'.repeat(LABEL_MAX_LENGTH + 1) })))
    v.safeParse(PanelSchema, panel)
    let issues: readonly string[] = []
    const duration = timed(() => {
      issues = issuesOf(PanelSchema, panel)
    })
    expect(issues).toHaveLength(PANEL_MAX_ITEMS * ISSUES_PER_INVALID_ITEM)
    expect(duration).toBeLessThan(FAST_BUDGET_MS)
  })

  it('validates 1 000 maximal links under the per-pass budget', () => {
    const panel = menu(countFrom(PANEL_MAX_ITEMS).map(maximalLink))
    expect(issuesOf(PanelSchema, panel)).toEqual([])
    expect(timeIt(() => v.safeParse(PanelSchema, panel), LINK_PASSES)).toBeLessThan(LINK_PASS_BUDGET_MS)
  })

  it('refuses a radial entry with 87 000 children with a single issue, fast', () => {
    const entry = { version: 1, ...leaf('actions'), children: countFrom(HUGE_COUNT).map((index) => leaf(`child-${index}`)) }
    v.safeParse(RadialEntrySchema, entry)
    let issues: readonly string[] = []
    const duration = timed(() => {
      issues = issuesOf(RadialEntrySchema, entry)
    })
    expect(issues).toEqual(['children: tooMany'])
    expect(duration).toBeLessThan(FAST_BUDGET_MS)
  })

  it('refuses a third radial level 100 000 deep without walking it', () => {
    const entry = { version: 1, ...leaf('actions'), children: [leaf('child', { children: nested(DEEP_LEVELS, 'children') })] }
    let issues: readonly string[] = []
    const duration = timed(() => {
      issues = issuesOf(RadialEntrySchema, entry)
    })
    expect(issues).toEqual(['children.0.children: wrongType'])
    expect(duration).toBeLessThan(FAST_BUDGET_MS)
  })

  it('refuses a form item holding a deep value in a text field without walking it', () => {
    const deep = nested(DEEP_LEVELS, 'child')
    const field = { kind: ItemKind.Text, id: 'name', label: deep, value: deep, maxLength: 5, rules: deep }
    let issues: readonly string[] = []
    const duration = timed(() => {
      issues = issuesOf(PanelSchema, { ...menu([field]), kind: 'form', submitLabel: 'x' })
    })
    expect(issues).toEqual(['items.0.label: wrongType', 'items.0.value: wrongType', 'items.0.rules: wrongType'])
    expect(duration).toBeLessThan(FAST_BUDGET_MS)
  })

  it('refuses a call result of a million errors with a single tooMany issue, fast', () => {
    const result = { status: CallStatus.Refused, errors: countFrom(ERROR_COUNT).map(() => ({ path: 'a', code: ContractErrorCode.Missing })) }
    v.safeParse(CallResultSchema, result)
    let issues: readonly string[] = []
    const duration = timed(() => {
      issues = issuesOf(CallResultSchema, result)
    })
    expect(issues).toEqual(['errors: tooMany'])
    expect(MAX_REPORTED_ERRORS).toBeLessThan(ERROR_COUNT)
    expect(duration).toBeLessThan(FAST_BUDGET_MS)
  })
})
