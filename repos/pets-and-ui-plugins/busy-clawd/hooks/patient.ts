import { test as run } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

/**
 * For the tests: Claude Code's own `test`, but with time to spare. It gives five seconds, and on a slow or busy computer some take
 * longer though nothing is wrong. One that never ends is still stopped.
 */
export const test = (name: string, body: TestBody): void => run(name, { timeoutMs: 300_000 }, body)

/**
 * When his ticks come late he takes the computer for too busy, and asks for no drawing until they have been on time for a while. On a
 * slow one that happens in a test as well, as one tick waits until the wardrobe is drawn. So where he is watched beside something that
 * takes long, he gets the time to be back in step before he goes on. Anywhere else nothing is different.
 */
export const paced = <Him extends { advance: (ms: number) => Promise<unknown> }>(him: Him): Him => {
  let heardAt = performance.now()
  const advance = async (ms: number): Promise<void> => {
    if (performance.now() - heardAt > 200) {
      for (let i = 0; i < 6; i++) {
        for (const from = performance.now(); performance.now() - from < 130; );
        await him.advance(33)
      }
    }
    // Something may also have held him up on the way, so it counts from here.
    heardAt = performance.now()
    await him.advance(ms)
  }

  return { ...him, advance }
}
