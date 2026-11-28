import { describe, expect, it } from 'vitest'
import { KIT_READY_EVENT, KIT_RESOURCE, REPLY_EXPORT } from '@openmemorykit/ui/contract'

describe('kit link constants', () => {
  it('keep the names shared by the kit, the TS SDK and the Lua SDK', () => {
    expect({ KIT_RESOURCE, REPLY_EXPORT, KIT_READY_EVENT }).toEqual({
      KIT_RESOURCE: 'omk_ui',
      REPLY_EXPORT: 'omk_ui_reply',
      KIT_READY_EVENT: 'omk_ui:ready',
    })
  })
})
