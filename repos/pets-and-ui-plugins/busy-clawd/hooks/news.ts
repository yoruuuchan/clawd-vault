import type { Act, Cut, Doing, Mail, Spent } from '../types'
import type { How, Running } from './aside'
import type { Listed } from './team'

/**
 * Everything that can happen, in his own words and never in Claude Code's. `register.tsx` puts what it hears like this, and
 * `mind.ts` has what he makes of it. For whatever is added here, the type check asks for a case in `mind.ts` and a line in `TELLS`
 * in `head.ts`.
 */
export type News =
  // ---- A response ----
  /**
   * Somebody wants something: a person, another session, an agent of his, or nobody, as when something scheduled goes off or a
   * note says how something in the background goes on. `over` are those which that note says are over, and `isOngoing` is one with
   * other news. It only comes `isMeanwhile` if a response is under way, and otherwise it starts the next.
   */
  | { is: 'asked'; by: 'person' | 'session' | 'agent' | 'schedule' | 'note'; over: readonly string[]; isOngoing: boolean; isMeanwhile: boolean }
  /** A response comes up, and it begins once he has heard what time it is, `at`, if that matters. */
  | { is: 'comesUp' }
  | { is: 'begins'; at: number | undefined }
  | { is: 'ends'; how: 'answer' | 'refusal' | 'error' | 'aborted' }
  | { is: 'endedAt'; at: number }
  /** Someone said no to a permission, and the response is about to end because of that. */
  | { is: 'toldNo' }
  /** Another conversation takes this one's place. */
  | { is: 'startsOver' }
  /** He was loaded afresh, and this is what he was last told. */
  | { is: 'reloaded'; last: Doing }

  // ---- His own work ----
  /** A request goes out, and it is over with. */
  | { is: 'asks' }
  | { is: 'answered' }
  /** He thinks, or writes: words, or what a tool is to do. That tool's `id` is there if nobody hears how it goes on. */
  | { is: 'thinks' }
  | { is: 'writes'; act: Act; id?: string }
  | { is: 'tool'; id: string; act: Act }
  | { is: 'toolOver'; id: string }
  /** What a tool started goes by these. */
  | { is: 'started'; ids: readonly string[] }
  | { is: 'compacts'; id: number }
  | { is: 'compacted'; id: number; isDone?: boolean }
  /** The working word that Claude Code shows. */
  | { is: 'word'; word: string }

  // ---- Getting through ----
  /** A request failed and is tried again; nothing has arrived for so long that he can't get through; something may have arrived, and it has. */
  | { is: 'triesAgain' }
  | { is: 'stuck' }
  | { is: 'maybeThrough' }
  | { is: 'through' }
  /** Why a response is about to end in an error: there was no answer, there is no usage left, or something else. */
  | { is: 'failed'; why: 'noAnswer' | 'noUsage' | 'other' }
  /** What was found out about usage: he is out of it, or there is some. */
  | { is: 'usage'; spent: Spent | undefined }

  // ---- His agents ----
  | { is: 'agentBegan'; id: string }
  | { is: 'agentEnded'; id: string; how: Cut | undefined }
  /** One of them starts an agent itself. */
  | { is: 'startsAgents' }
  /** All of them, looked up for the place of one, or to count them. `asOf` is how much he had heard of them by then. */
  | { is: 'placed'; id: string; all: readonly Listed[] }
  | { is: 'counted'; all: readonly Listed[]; asOf: number }
  /** The mini of one without work has left. */
  | { is: 'left'; number: number }

  // ---- Messages ----
  /** One is on its way out, and it is there: `to` is whom it was for. Without that it came to nothing. */
  | { is: 'sends' }
  | { is: 'sent'; to?: string; all: readonly Listed[] }
  /** One to or from another session is there. */
  | { is: 'letter'; way: Mail['way'] }

  // ---- What is left running beside him ----
  | { is: 'leftRunning'; one: Running }
  /** An agent left it running, not he. */
  | { is: 'theirs'; id: string }
  /** All that still runs, whoever left it. */
  | { is: 'listed'; all: readonly Running[] }
  | { is: 'over'; id: string; how: How }
  /** Nothing was heard of any of a kind for so long that it is as good as over. */
  | { is: 'forgotten'; kind: string }
