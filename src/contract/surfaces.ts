import * as v from 'valibot'
import { identifiedListOf } from './collections'
import { DescriptionSchema, IdentifierSchema, integerBetween, LabelSchema, oneOf } from './identifiers'
import { ConfirmContentEntries } from './items'
import {
  NOTIFICATION_DURATION_MAX_MS,
  NOTIFICATION_DURATION_MIN_MS,
  PROMPT_HOLD_MAX_MS,
  PROMPT_HOLD_MIN_MS,
  RADIAL_MAX_CHILDREN,
} from './limits'
import { VersionSchema } from './panels'
import { ContractErrorCode, IconName, NotificationTone, PromptMode } from './vocabularies'

const strict = ContractErrorCode.WrongType

export const NotificationSchema = v.strictObject(
  {
    version: VersionSchema,
    tone: oneOf(NotificationTone),
    title: LabelSchema,
    text: v.exactOptional(DescriptionSchema),
    durationMs: v.exactOptional(integerBetween(NOTIFICATION_DURATION_MIN_MS, NOTIFICATION_DURATION_MAX_MS)),
    key: v.exactOptional(IdentifierSchema),
  },
  strict,
)
export type Notification = v.InferOutput<typeof NotificationSchema>

export const ConfirmRequestSchema = v.strictObject({ ...ConfirmContentEntries, version: VersionSchema, id: IdentifierSchema }, strict)
export type ConfirmRequest = v.InferOutput<typeof ConfirmRequestSchema>

export const PromptSchema = v.strictObject(
  {
    version: VersionSchema,
    id: IdentifierSchema,
    label: LabelSchema,
    mode: oneOf(PromptMode),
    holdMs: v.exactOptional(integerBetween(PROMPT_HOLD_MIN_MS, PROMPT_HOLD_MAX_MS)),
  },
  strict,
)
export type Prompt = v.InferOutput<typeof PromptSchema>

const radialLeafEntries = { id: IdentifierSchema, label: LabelSchema, description: DescriptionSchema, icon: oneOf(IconName) }

export const RadialLeafSchema = v.strictObject({ ...radialLeafEntries, children: v.exactOptional(v.never(strict)) }, strict)
export type RadialLeaf = v.InferOutput<typeof RadialLeafSchema>

export const RadialEntrySchema = v.strictObject(
  { ...radialLeafEntries, version: VersionSchema, children: v.exactOptional(identifiedListOf(RadialLeafSchema, RADIAL_MAX_CHILDREN)) },
  strict,
)
export type RadialEntry = v.InferOutput<typeof RadialEntrySchema>
