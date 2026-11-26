import * as v from 'valibot'
import { identifiedListOf, recordOf } from './collections'
import { boundedText, DescriptionSchema, FlagSchema, IdentifierSchema, LabelSchema } from './identifiers'
import { ItemSchema } from './items'
import { PANEL_MAX_ITEMS, TEXT_MAX_LENGTH } from './limits'
import { ContractErrorCode, ContractVersion, FormOutcome, PanelKind } from './vocabularies'

const strict = ContractErrorCode.WrongType

export const VersionSchema = v.literal(ContractVersion.V1, ContractErrorCode.UnsupportedVersion)

const panelEntries = {
  version: VersionSchema,
  id: IdentifierSchema,
  title: LabelSchema,
  subtitle: v.exactOptional(LabelSchema),
  items: identifiedListOf(ItemSchema, PANEL_MAX_ITEMS),
  emptyText: v.exactOptional(DescriptionSchema),
}

export const MenuPanelSchema = v.strictObject({ ...panelEntries, kind: v.literal(PanelKind.Menu, ContractErrorCode.UnknownValue) }, strict)
export type MenuPanel = v.InferOutput<typeof MenuPanelSchema>

export const FormPanelSchema = v.strictObject({ ...panelEntries, kind: v.literal(PanelKind.Form, ContractErrorCode.UnknownValue), submitLabel: LabelSchema }, strict)
export type FormPanel = v.InferOutput<typeof FormPanelSchema>

export const PanelSchema = v.variant('kind', [MenuPanelSchema, FormPanelSchema], ContractErrorCode.UnknownValue)
export type Panel = v.InferOutput<typeof PanelSchema>

export const FormResultSchema = v.variant(
  'outcome',
  [
    v.strictObject({ outcome: v.literal(FormOutcome.Accepted, ContractErrorCode.UnknownValue), keepOpen: v.exactOptional(FlagSchema) }, strict),
    v.strictObject(
      {
        outcome: v.literal(FormOutcome.Rejected, ContractErrorCode.UnknownValue),
        fieldErrors: v.exactOptional(recordOf(boundedText(TEXT_MAX_LENGTH), PANEL_MAX_ITEMS)),
        message: v.exactOptional(DescriptionSchema),
      },
      strict,
    ),
  ],
  ContractErrorCode.UnknownValue,
)
export type FormResult = v.InferOutput<typeof FormResultSchema>
