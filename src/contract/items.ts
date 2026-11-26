import * as v from 'valibot'
import { identifiedListOf, issuePath, listOf } from './collections'
import { boundedText, DescriptionSchema, DisplayValueSchema, FlagSchema, IdentifierSchema, integerBetween, LabelSchema, oneOf } from './identifiers'
import { CYCLE_MAX_OPTIONS, FIELD_MAX_LENGTH_MAX, FIELD_MAX_LENGTH_MIN, FIELD_MAX_RULES } from './limits'
import { RuleSchema } from './rules'
import { ActionVariant, BadgeTone, ContractErrorCode, IconName, ItemKind, RuleKind } from './vocabularies'

export const BadgeSchema = v.strictObject({ tone: oneOf(BadgeTone), label: LabelSchema }, ContractErrorCode.WrongType)
export type Badge = v.InferOutput<typeof BadgeSchema>

export const DisabledSchema = v.strictObject({ reason: DescriptionSchema }, ContractErrorCode.WrongType)
export type Disabled = v.InferOutput<typeof DisabledSchema>

export const ConfirmContentEntries = {
  title: LabelSchema,
  text: DescriptionSchema,
  confirmLabel: LabelSchema,
  cancelLabel: v.exactOptional(LabelSchema),
  danger: v.exactOptional(FlagSchema),
}
export const ConfirmContentSchema = v.strictObject(ConfirmContentEntries, ContractErrorCode.WrongType)
export type ConfirmContent = v.InferOutput<typeof ConfirmContentSchema>

const kindOf = <Kind extends ItemKind>(kind: Kind): v.LiteralSchema<Kind, ContractErrorCode> => v.literal(kind, ContractErrorCode.UnknownValue)

const commonEntries = {
  id: IdentifierSchema,
  label: LabelSchema,
  description: v.exactOptional(DescriptionSchema),
  icon: v.exactOptional(oneOf(IconName)),
  disabled: v.exactOptional(DisabledSchema),
}
const strict = ContractErrorCode.WrongType

const CycleOptionSchema = v.strictObject({ id: IdentifierSchema, label: LabelSchema }, strict)
const OptionsSchema = v.pipe(identifiedListOf(CycleOptionSchema, CYCLE_MAX_OPTIONS), v.minLength(1, ContractErrorCode.Missing))

const ActionItemSchema = v.strictObject(
  {
    ...commonEntries,
    kind: kindOf(ItemKind.Action),
    variant: v.exactOptional(oneOf(ActionVariant)),
    confirm: v.exactOptional(ConfirmContentSchema),
    busy: v.exactOptional(FlagSchema),
  },
  strict,
)
const LinkItemSchema = v.strictObject({ ...commonEntries, kind: kindOf(ItemKind.Link), value: v.exactOptional(DisplayValueSchema), badge: v.exactOptional(BadgeSchema) }, strict)
const InfoItemSchema = v.strictObject({ ...commonEntries, kind: kindOf(ItemKind.Info), value: DisplayValueSchema, badge: v.exactOptional(BadgeSchema) }, strict)
const CycleItemSchema = v.strictObject({ ...commonEntries, kind: kindOf(ItemKind.Cycle), options: OptionsSchema, value: v.string(strict) }, strict)
const ToggleItemSchema = v.strictObject({ ...commonEntries, kind: kindOf(ItemKind.Toggle), value: FlagSchema }, strict)
const TextItemSchema = v.strictObject(
  {
    ...commonEntries,
    kind: kindOf(ItemKind.Text),
    value: boundedText(FIELD_MAX_LENGTH_MAX),
    maxLength: integerBetween(FIELD_MAX_LENGTH_MIN, FIELD_MAX_LENGTH_MAX),
    placeholder: v.exactOptional(LabelSchema),
    rules: v.exactOptional(listOf(RuleSchema, FIELD_MAX_RULES)),
  },
  strict,
)
const SectionItemSchema = v.strictObject({ kind: kindOf(ItemKind.Section), id: IdentifierSchema, label: LabelSchema }, strict)

const ItemVariantSchema = v.variant(
  'kind',
  [ActionItemSchema, LinkItemSchema, InfoItemSchema, CycleItemSchema, ToggleItemSchema, TextItemSchema, SectionItemSchema],
  ContractErrorCode.UnknownValue,
)
type ItemShape = v.InferOutput<typeof ItemVariantSchema>
type TextShape = v.InferOutput<typeof TextItemSchema>
type ItemIssueAdder = v.RawCheckAddIssue<ItemShape>

function checkText(item: TextShape, addIssue: ItemIssueAdder): void {
  if (item.value.length > item.maxLength && item.value.length <= FIELD_MAX_LENGTH_MAX) addIssue({ message: ContractErrorCode.TooLong, path: issuePath(item, ['value']) })
  item.rules?.forEach((rule, index) => {
    if (rule.kind === RuleKind.MinLength && rule.min > item.maxLength && rule.min <= FIELD_MAX_LENGTH_MAX) {
      addIssue({ message: ContractErrorCode.OutOfRange, path: issuePath(item, ['rules', index, 'min']) })
    }
  })
}

function checkItem({ dataset, addIssue }: v.RawCheckContext<ItemShape>): void {
  if (!dataset.typed) return
  const item = dataset.value
  if (item.kind === ItemKind.Cycle && !item.options.some((option) => option.id === item.value)) {
    addIssue({ message: ContractErrorCode.UnknownValue, path: issuePath(item, ['value']) })
  }
  if (item.kind === ItemKind.Text) checkText(item, addIssue)
}

export const ItemSchema = v.pipe(ItemVariantSchema, v.rawCheck<ItemShape>(checkItem))
export type Item = v.InferOutput<typeof ItemSchema>
