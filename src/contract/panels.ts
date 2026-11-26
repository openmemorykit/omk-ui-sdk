import * as v from 'valibot'
import { identifiedListOf, recordOf } from './collections'
import { boundedText, DescriptionSchema, FlagSchema, IdentifierSchema, LabelSchema, readonlyUnion, VersionSchema } from './identifiers'
import { ItemSchema } from './items'
import { PANEL_MAX_ITEMS, TEXT_MAX_LENGTH } from './limits'
import { ContractErrorCode, FormOutcome, PanelKind } from './vocabularies'

const strict = ContractErrorCode.WrongType

const panelEntries = {
  version: VersionSchema,
  id: IdentifierSchema,
  title: LabelSchema,
  subtitle: v.exactOptional(LabelSchema),
  items: identifiedListOf(ItemSchema, PANEL_MAX_ITEMS),
  emptyText: v.exactOptional(DescriptionSchema),
}

const MenuShape = v.object({ ...panelEntries, kind: v.literal(PanelKind.Menu, ContractErrorCode.UnknownValue) }, strict)
export const MenuPanelSchema = v.pipe(MenuShape, v.readonly())
export type MenuPanel = v.InferOutput<typeof MenuPanelSchema>

const FormShape = v.object({ ...panelEntries, kind: v.literal(PanelKind.Form, ContractErrorCode.UnknownValue), submitLabel: LabelSchema }, strict)
export const FormPanelSchema = v.pipe(FormShape, v.readonly())
export type FormPanel = v.InferOutput<typeof FormPanelSchema>

export const PanelSchema = readonlyUnion(v.variant('kind', [MenuShape, FormShape], ContractErrorCode.UnknownValue))
export type Panel = v.InferOutput<typeof PanelSchema>

export const FormResultSchema = readonlyUnion(v.variant(
  'outcome',
  [
    v.object({ outcome: v.literal(FormOutcome.Accepted, ContractErrorCode.UnknownValue), keepOpen: v.exactOptional(FlagSchema) }, strict),
    v.object(
      {
        outcome: v.literal(FormOutcome.Rejected, ContractErrorCode.UnknownValue),
        fieldErrors: v.exactOptional(recordOf(boundedText(TEXT_MAX_LENGTH), PANEL_MAX_ITEMS)),
        message: v.exactOptional(DescriptionSchema),
      },
      strict,
    ),
  ],
  ContractErrorCode.UnknownValue,
))
export type FormResult = v.InferOutput<typeof FormResultSchema>
