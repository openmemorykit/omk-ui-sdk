import { describe, expect, it } from 'vitest'
import {
  ActionVariant,
  BadgeTone,
  CallStatus,
  CloseReason,
  ContractErrorCode,
  ContractVersion,
  FormOutcome,
  IconName,
  ItemKind,
  NotificationTone,
  OpenBlocker,
  PanelKind,
  PromptMode,
  ReplyKind,
  RuleKind,
  TextFormat,
} from '@openmemorykit/ui/contract'
import { SdkWarningKind } from '@openmemorykit/ui/sdk/core'

const JSON_INDENT = 2
const FIXTURE_FILES = import.meta.glob('../../fixtures/vocabularies.json', { eager: true, query: '?raw', import: 'default' })
const FIXTURE_KEY = '../../fixtures/vocabularies.json'

const VOCABULARIES: Readonly<Record<string, Readonly<Record<string, string | number>>>> = {
  ActionVariant,
  BadgeTone,
  CallStatus,
  CloseReason,
  ContractErrorCode,
  ContractVersion,
  FormOutcome,
  IconName,
  ItemKind,
  NotificationTone,
  OpenBlocker,
  PanelKind,
  PromptMode,
  ReplyKind,
  RuleKind,
  SdkWarningKind,
  TextFormat,
}

const LISTED_BY_THE_LUA_INTERFACE = [
  'ContractVersion',
  'PanelKind',
  'ItemKind',
  'ActionVariant',
  'IconName',
  'RuleKind',
  'TextFormat',
  'NotificationTone',
  'BadgeTone',
  'CloseReason',
  'ReplyKind',
  'CallStatus',
  'FormOutcome',
  'ContractErrorCode',
  'OpenBlocker',
  'PromptMode',
  'SdkWarningKind',
]

function sortedByKey<Value>(table: Readonly<Record<string, Value>>): Record<string, Value> {
  return Object.fromEntries(Object.entries(table).sort(([left], [right]) => (left < right ? -1 : 1)))
}

function vocabulariesAsJson(): string {
  const sorted = Object.fromEntries(Object.entries(sortedByKey(VOCABULARIES)).map(([name, vocabulary]) => [name, sortedByKey(vocabulary)]))
  return `${JSON.stringify(sorted, null, JSON_INDENT)}\n`
}

describe('fixtures/vocabularies.json', () => {
  it('lists the vocabularies of the Lua interface, and nothing else', () => {
    expect(Object.keys(VOCABULARIES).sort()).toEqual([...LISTED_BY_THE_LUA_INTERFACE].sort())
  })

  it('is up to date with the TS sources (npm run fixtures:write rewrites it, and fails when it is missing)', async () => {
    expect(FIXTURE_FILES, 'fixtures/vocabularies.json is missing: restore it with git, it is never created by a test run').toHaveProperty([FIXTURE_KEY])
    await expect(vocabulariesAsJson()).toMatchFileSnapshot('../../fixtures/vocabularies.json')
  })
})
