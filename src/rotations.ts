import { addTime, duration, matchState } from './match.ts'
import type { Lineup } from './match.ts'
import { newId } from './model.ts'
import type { Change, Game } from './model.ts'

export function canApply(lineup: Lineup, change: Change) {
  return lineup.includes(change.off) && !lineup.includes(change.on)
}

// Plans are proposals, not events. A late change must not silently replace the wrong player.
export function forecast(game: Game, at: number, until = duration(game), exclude?: string) {
  const { lineup, seconds } = matchState(game, at)
  const invalid = new Set<string>()
  const changes = game.plan
    .filter(p => p.id !== exclude && p.at <= until)
    .sort((a, b) => a.at - b.at)
  let last = at
  for (const change of changes) {
    if (!canApply(lineup, change)) {
      invalid.add(change.id)
      continue
    }
    const when = Math.max(last, change.at)
    addTime(seconds, lineup, when - last)
    lineup[lineup.indexOf(change.off)] = change.on
    last = when
  }
  addTime(seconds, lineup, Math.max(0, until - last))
  return { changes, invalid, lineup, seconds }
}

function allocation(played: Map<string, number>, left: number, places: number) {
  const budget = left * places
  const needed = (target: number, time: number) => Math.max(0, Math.min(left, target - time))
  // Find the highest common final time we can still offer. A late arrival can
  // only play the time left, and nobody can give back minutes already played.
  let low = 0
  let high = Math.max(...played.values()) + left + 1
  while (high - low > 1) {
    const target = Math.floor((low + high) / 2)
    let cost = 0
    for (const time of played.values()) cost += needed(target, time)
    if (cost > budget) high = target
    else low = target
  }
  const remaining = new Map<string, number>()
  let spare = budget
  for (const [id, time] of played) {
    const amount = needed(low, time)
    remaining.set(id, amount)
    spare -= amount
  }
  for (const [id, amount] of remaining) {
    if (spare && amount < left && played.get(id)! <= low) {
      remaining.set(id, amount + 1)
      spare--
    }
  }
  return remaining
}

export function suggest(game: Game, at: number, interval = 0) {
  const { lineup, seconds } = matchState(game, at)
  const count = game.available.length
  const playing = lineup.filter(Boolean).length
  const left = duration(game) - at
  if (!playing || playing === count || left <= 1) return []

  const plan: Change[] = []
  function rotate(when: number, next: string[]) {
    const incoming = next.filter(id => !lineup.includes(id))
    for (const [slot, off] of lineup.entries()) {
      if (!off || next.includes(off)) continue
      const on = incoming.shift()!
      plan.push({ id: newId(), at: when, off, on })
      lineup[slot] = on
    }
  }
  if (interval > 0) {
    for (let when = at + interval; when < duration(game); when += interval) {
      addTime(seconds, lineup, interval)
      const ordered = [...game.available].sort((a, b) => seconds.get(a)! - seconds.get(b)!
        || Number(lineup.includes(b)) - Number(lineup.includes(a)))
      rotate(when, ordered.slice(0, playing))
    }
    return plan
  }

  const owed = allocation(seconds, left, playing)
  let remaining = left
  while (remaining > 0) {
    // Keep the current bench unless someone has used up all their playing
    // time or needs to stay on for every remaining second.
    const bench = game.available.filter(id => owed.get(id)! < remaining)
      .sort((a, b) => Number(owed.get(b) === 0) - Number(owed.get(a) === 0)
        || Number(lineup.includes(a)) - Number(lineup.includes(b))
        || owed.get(a)! - owed.get(b)!)
      .slice(0, count - playing)
    const next = game.available.filter(id => !bench.includes(id))
    rotate(duration(game) - remaining, next)
    const step = Math.min(...next.map(id => owed.get(id)!), ...bench.map(id => remaining - owed.get(id)!))
    for (const id of next) owed.set(id, owed.get(id)! - step)
    remaining -= step
  }
  return plan
}
