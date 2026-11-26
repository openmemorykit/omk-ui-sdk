/* eslint-disable local/no-comments -- a ts-expect-error directive is a comment */
import * as v from 'valibot'
import { describe, expect, it } from 'vitest'
import { ContractVersion, ItemKind, ItemSchema, PanelKind, PanelSchema } from '@openmemorykit/ui/contract'
import type { Item, Panel } from '@openmemorykit/ui/contract'

describe('inferred types', () => {
  it('refuses an unknown kind and an explicit undefined at compile time', () => {
    // @ts-expect-error an unknown kind is not an item
    const unknownKind: Item = { kind: 'foo', id: 'a', label: 'a' }
    // @ts-expect-error exactOptional refuses an explicit undefined
    const undefinedDescription: Item = { kind: ItemKind.Section, id: 'a', label: 'a', description: undefined }
    const valid: Item = { kind: ItemKind.Link, id: 'a', label: 'a', description: 'text' }
    const panel: Panel = { version: ContractVersion.V1, kind: PanelKind.Menu, id: 'main', title: 'Main', items: [valid] }
    expect(unknownKind).toBeDefined()
    expect(undefinedDescription).toBeDefined()
    expect(v.is(PanelSchema, panel)).toBe(true)
    expect(v.is(ItemSchema, valid)).toBe(true)
  })

  it('narrows an item by its kind', () => {
    const item: Item = { kind: ItemKind.Toggle, id: 'a', label: 'a', value: true }
    const value = item.kind === ItemKind.Toggle ? item.value : undefined
    expect(value).toBe(true)
  })
})
