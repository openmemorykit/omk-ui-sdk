import type { ValueOf } from '@openmemorykit/core/shared'
import * as v from 'valibot'
import { IDENTIFIER_PATTERN, LABEL_MAX_LENGTH, TEXT_MAX_LENGTH, VALUE_MAX_LENGTH } from './limits'
import { ContractErrorCode, ContractVersion } from './vocabularies'

export const RESERVED_NAMES = ['constructor', 'prototype', '__proto__'] as const

export const IdentifierSchema = v.pipe(
  v.string(ContractErrorCode.WrongType),
  v.regex(IDENTIFIER_PATTERN, ContractErrorCode.BadIdentifier),
  v.notValues(RESERVED_NAMES, ContractErrorCode.BadIdentifier),
)

export const VersionSchema = v.literal(ContractVersion.V1, ContractErrorCode.UnsupportedVersion)

export function isTable(input: unknown): input is Readonly<Record<string, unknown>> {
  return typeof input === 'object' && input !== null && !Array.isArray(input)
}

export function boundedText(maxLength: number): v.GenericSchema<unknown, string> {
  return v.pipe(v.string(ContractErrorCode.WrongType), v.maxLength(maxLength, ContractErrorCode.TooLong))
}

export function oneOf<Vocabulary extends Readonly<Record<string, string>>>(vocabulary: Vocabulary): v.GenericSchema<unknown, ValueOf<Vocabulary>> {
  return v.picklist(Object.values(vocabulary) as ValueOf<Vocabulary>[], ContractErrorCode.UnknownValue)
}

export function integerBetween(minimum: number, maximum: number): v.GenericSchema<unknown, number> {
  return v.pipe(
    v.number(ContractErrorCode.WrongType),
    v.integer(ContractErrorCode.WrongType),
    v.minValue(minimum, ContractErrorCode.OutOfRange),
    v.maxValue(maximum, ContractErrorCode.OutOfRange),
  )
}

type WrongTypeObject<Entries extends v.ObjectEntries> = v.ObjectSchema<Entries, typeof ContractErrorCode.WrongType>

export function readonlyObject<Entries extends v.ObjectEntries>(
  entries: Entries,
): v.SchemaWithPipe<readonly [WrongTypeObject<Entries>, v.ReadonlyAction<v.InferOutput<WrongTypeObject<Entries>>>]> {
  return v.pipe(v.object(entries, ContractErrorCode.WrongType), v.readonly())
}

export function readonlyUnion<Schema extends v.GenericSchema>(schema: Schema): v.GenericSchema<unknown, Readonly<v.InferOutput<Schema>>> {
  return v.pipe(
    v.lazy((input) => (isTable(input) ? schema : v.never(ContractErrorCode.WrongType))),
    v.readonly(),
  )
}

export const LabelSchema = boundedText(LABEL_MAX_LENGTH)
export const DescriptionSchema = boundedText(TEXT_MAX_LENGTH)
export const DisplayValueSchema = boundedText(VALUE_MAX_LENGTH)
export const FlagSchema = v.boolean(ContractErrorCode.WrongType)
