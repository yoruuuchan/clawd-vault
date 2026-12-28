import type { EngineInterface } from 'claude-code'
import { expect } from 'claude-code/testing'

import { test } from './patient'
import { keepMaterial, lookAtMaterial, materialFrom, materialNow } from './style'

// What he is made of in a terminal, and what becomes of that between sessions and conversations.

/** One session, and the store it shares with the others, which can be out of order. */
const session = (kept = new Map<string, unknown>()) => {
  const held = new Map<string, { value: unknown; version: number }>()
  const is = { unread: false, unwritten: false }
  const $ = {
    state: {
      get: async ({ key }: { key: string }) => held.get(key) ?? { value: undefined, version: 0 },
      set: async ({ key }: { key: string }, value: unknown) => {
        const version = (held.get(key)?.version ?? 0) + 1
        held.set(key, { value, version })
        return { isSet: true, version }
      },
    },
    store: {
      get: async (key: string) => {
        if (is.unread) throw new Error('it could not be read')
        return kept.get(key)
      },
      set: async (key: string, value: unknown) => {
        if (is.unwritten) throw new Error('its lock was never free')
        kept.set(key, value)
      },
    },
  } as unknown as EngineInterface

  return { $, is, held, kept }
}
const settle = async (): Promise<void> => {
  for (let i = 0; i < 100; i++) await Promise.resolve()
}

test('whatever nonsense is kept, it goes by the terminal', () => {
  for (const kept of [undefined, null, '', 'dots', 3, [], ['quarters'], { style: 'quarters' }]) expect(materialFrom(kept)).toBe('auto')
  expect([materialFrom('blocks'), materialFrom('quarters')]).toEqual(['blocks', 'quarters'])
})

test('it counts at once, is kept, and comes from another session with the next message', async () => {
  const { $, kept } = session()
  expect(await materialNow($)).toBe('auto')
  // Nobody picked anything, so nothing is kept.
  await lookAtMaterial($)
  expect(kept.size).toBe(0)
  await keepMaterial($, 'quarters')
  expect(await materialNow($)).toBe('quarters')
  await settle()
  expect(kept.get('style')).toBe('quarters')
  kept.set('style', 'blocks')
  expect(await materialNow($)).toBe('quarters')
  await lookAtMaterial($)
  expect(await materialNow($)).toBe('blocks')
})

test('with a store that is out of order it still counts here, in the next conversation too, and is kept once it can be', async () => {
  const { $, is, held, kept } = session()
  is.unread = is.unwritten = true
  await keepMaterial($, 'quarters')
  held.clear()
  await lookAtMaterial($).catch(() => undefined)
  expect([await materialNow($), kept.size]).toEqual(['quarters', 0])
  is.unread = is.unwritten = false
  await lookAtMaterial($)
  expect([await materialNow($), kept.get('style')]).toEqual(['quarters', 'quarters'])
})
