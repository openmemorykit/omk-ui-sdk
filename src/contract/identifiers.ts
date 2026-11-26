import type { ValueOf } from '@openmemorykit/core/shared'
import * as v from 'valibot'
import { IDENTIFIER_PATTERN, LABEL_MAX_LENGTH, TEXT_MAX_LENGTH, VALUE_MAX_LENGTH } from './limits'
import { ContractErrorCode } from './vocabularies'

export const IdentifierSchema = v.pipe(v.string(ContractErrorCode.WrongType), v.regex(IDENTIFIER_PATTERN, ContractErrorCode.BadIdentifier))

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

export const LabelSchema = boundedText(LABEL_MAX_LENGTH)
export const DescriptionSchema = boundedText(TEXT_MAX_LENGTH)
export const DisplayValueSchema = boundedText(VALUE_MAX_LENGTH)
export const FlagSchema = v.boolean(ContractErrorCode.WrongType)
