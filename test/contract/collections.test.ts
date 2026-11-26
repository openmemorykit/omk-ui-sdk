import * as v from 'valibot'
import { describe, expect, it } from 'vitest'
import { listOf, recordOf } from '@openmemorykit/ui/contract'
import { issuesOf } from './helpers'

const MAX_ENTRIES = 3
const NameSchema = v.string('wrongType')
const names = listOf(NameSchema, MAX_ENTRIES)
const record = recordOf(NameSchema, MAX_ENTRIES)
const wrapped = v.strictObject({ names })

describe('listOf', () => {
  it('keeps an array as it is', () => {
    expect(v.parse(names, ['first', 'second'])).toEqual(['first', 'second'])
  })

  it('turns an empty table into an empty list', () => {
    expect(v.parse(names, {})).toEqual([])
  })

  it('turns a table keyed 1..n into a list in order', () => {
    expect(v.parse(names, { '2': 'second', '1': 'first' })).toEqual(['first', 'second'])
  })

  it('reports keyed holes as a sparse list at the path of the list', () => {
    expect(issuesOf(wrapped, { names: { '1': 'first', '3': 'third' } })).toEqual(['names: sparseList'])
  })

  it('treats a table not starting at 1 as sparse', () => {
    expect(issuesOf(names, { '2': 'second' })).toEqual([': sparseList'])
  })

  it.each([
    ['a non canonical integer key', { '01': 'first' }],
    ['a word key', { a: 1 }],
    ['mixed keys', { '1': 'first', extra: 'second' }],
    ['a string', 'first'],
    ['null', null],
    ['a number', 1],
  ])('rejects %s as a wrong type with one issue', (_label, input) => {
    expect(issuesOf(wrapped, { names: input })).toEqual(['names: wrongType'])
  })

  it('bounds the length before the elements', () => {
    const tooMany = ['a', 'b', 'c', 1]
    expect(issuesOf(names, tooMany)).toEqual([': tooMany'])
  })

  it('bounds the length of a converted table too', () => {
    expect(issuesOf(names, { '1': 'a', '2': 'b', '3': 'c', '4': 'd' })).toEqual([': tooMany'])
  })

  it('checks every element with its own path', () => {
    expect(issuesOf(names, ['ok', 1])).toEqual(['1: wrongType'])
  })
})

describe('recordOf', () => {
  it('keeps a record', () => {
    expect(v.parse(record, { name: 'value' })).toEqual({ name: 'value' })
  })

  it('turns an empty list into an empty record', () => {
    expect(v.parse(record, [])).toEqual({})
  })

  it('refuses a non empty list', () => {
    expect(issuesOf(record, ['value'])).toEqual([': wrongType'])
  })

  it('keeps numeric keys as record keys', () => {
    expect(v.parse(record, { '1': 'x', '2': 'y' })).toEqual({ '1': 'x', '2': 'y' })
  })

  it('bounds the number of keys before the values', () => {
    expect(issuesOf(record, { one: 1, two: 2, three: 3, four: 4 })).toEqual([': tooMany'])
  })

  it('checks the key pattern', () => {
    expect(issuesOf(record, { Bad: 'value' })).toEqual(['Bad: badIdentifier'])
  })

  it('checks every value with its own path', () => {
    expect(issuesOf(record, { name: 1 })).toEqual(['name: wrongType'])
  })

  it.each([['a string', 'text'], ['null', null]])('rejects %s', (_label, input) => {
    expect(issuesOf(record, input)).toEqual([': wrongType'])
  })
})
