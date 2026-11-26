import * as v from 'valibot'
import { describe, expect, it } from 'vitest'
import { ERROR_PATH_MAX_LENGTH, MAX_REPORTED_ERRORS, NotificationSchema, NotificationTone, PanelSchema, RadialEntrySchema } from '@openmemorykit/ui/contract'
import { translateIssues, type TranslatedIssues } from '@openmemorykit/ui/validation'
import { countFrom, leaf, link, menu } from '../contract/helpers'
import { describeErrors, withoutKey } from './helpers'

const LONG_KEY_LENGTH = 1000
const OVERFLOW_FACTOR = 2
const STRICT_ITEMS = 3
const notification = { version: 1, tone: NotificationTone.Info, title: 'Saved' }

function translated(schema: v.GenericSchema, input: unknown): TranslatedIssues {
  const result = v.safeParse(schema, input)
  return translateIssues(result.success ? [] : result.issues)
}

function errorsFor(schema: v.GenericSchema, input: unknown): readonly string[] {
  return describeErrors(translated(schema, input).errors)
}

describe('translateIssues', () => {
  it('gives Missing for an absent key, before the message of the object', () => {
    expect(errorsFor(PanelSchema, menu([withoutKey(link('a'), 'label')]))).toEqual(['items.0.label: missing'])
    expect(errorsFor(PanelSchema, withoutKey(menu([]), 'version'))).toEqual(['version: missing'])
    expect(errorsFor(PanelSchema, menu([withoutKey(link('a'), 'kind')]))).toEqual(['items.0.kind: missing'])
  })

  it('takes the code from the message and gives WrongType otherwise', () => {
    expect(errorsFor(PanelSchema, menu([link('a', { label: 3 })]))).toEqual(['items.0.label: wrongType'])
    expect(errorsFor(v.object({ name: v.string() }), { name: 3 })).toEqual(['name: wrongType'])
  })

  it('names the accepted versions in the detail of UnsupportedVersion', () => {
    expect(errorsFor(PanelSchema, menu([], { version: 2 }))).toEqual(['version: unsupportedVersion (1)'])
  })

  it('gives an empty path to a root issue', () => {
    expect(errorsFor(PanelSchema, 'panel')).toEqual([': wrongType'])
  })

  it('keeps only the first issue of a path', () => {
    expect(errorsFor(NotificationSchema, { ...notification, durationMs: Number.POSITIVE_INFINITY })).toEqual(['durationMs: wrongType'])
  })

  it('reports at most 20 errors', () => {
    expect(translated(PanelSchema, menu(countFrom(MAX_REPORTED_ERRORS * OVERFLOW_FACTOR).map((index) => link(`l${index}`, { label: index })))).errors).toHaveLength(MAX_REPORTED_ERRORS)
  })

  it('cuts a path to the length a contract error accepts', () => {
    const longKey = 'k'.repeat(LONG_KEY_LENGTH)
    const [error] = translated(v.object({ [longKey]: v.string() }), { [longKey]: 0 }).errors
    expect(error?.path).toHaveLength(ERROR_PATH_MAX_LENGTH)
  })

  it('refuses an explicitly forbidden key instead of reporting it as unknown', () => {
    const result = translated(RadialEntrySchema, { version: 1, ...leaf('root'), children: [leaf('child', { children: [leaf('deep')] })] })
    expect(describeErrors(result.errors)).toEqual(['children.0.children: wrongType'])
    expect(result.unknownFields).toEqual([])
  })

  it('reports a strict unknown key once per path, with indices replaced by *', () => {
    const StrictListSchema = v.object({ items: v.array(v.strictObject({ id: v.string() })) })
    const result = translated(StrictListSchema, { items: countFrom(STRICT_ITEMS).map((index) => ({ id: `${index}`, foo: index })) })
    expect(result.errors).toEqual([])
    expect(result.unknownFields).toEqual(['items.*.foo'])
  })

  it('treats an absent key of a strict object as missing, not as unknown', () => {
    const result = translated(v.strictObject({ id: v.string() }), {})
    expect(describeErrors(result.errors)).toEqual(['id: missing'])
    expect(result.unknownFields).toEqual([])
  })

  it('reports at most 20 unknown fields', () => {
    const StrictListSchema = v.array(v.strictObject({ id: v.string() }))
    const input = countFrom(MAX_REPORTED_ERRORS * OVERFLOW_FACTOR).map((index) => ({ id: 'a', [`foo${index}`]: index }))
    expect(translated(StrictListSchema, input).unknownFields).toHaveLength(MAX_REPORTED_ERRORS)
  })
})
