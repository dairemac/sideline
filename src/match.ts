import { eligible, newId } from './model.ts'
import type { Game, Kind, MatchEvent, Player, Rules, Score, Squad } from './model.ts'

// Outfield lines run from the full backs towards the opposing goal.
const formations: Record<number, number[][]> = {
  3: [[1, 1], [2]],
  4: [[1, 1, 1], [2, 1]],
  5: [[1, 2, 1], [2, 2]],
  6: [[2, 1, 2], [1, 2, 2]],
  7: [[2, 2, 2], [1, 2, 2, 1]],
  8: [[2, 3, 2], [2, 2, 2, 1]],
  9: [[3, 2, 3], [2, 2, 2, 2]],
  10: [[3, 3, 3], [2, 2, 3, 2]],
  11: [[2, 2, 2, 2, 2], [3, 2, 2, 3]],
  12: [[3, 3, 2, 3], [2, 2, 3, 2, 2], [3, 2, 3, 3]],
  13: [[2, 3, 2, 3, 2], [3, 3, 3, 3]],
  14: [[3, 3, 2, 3, 2], [2, 3, 2, 3, 3]],
  15: [[3, 3, 2, 3, 3], [3, 3, 3, 3, 2]],
}

export function layouts(size: number) {
  return formations[size]
}

export function slots(formation: number[]) {
  const rows = [1, ...formation]
  return rows.flatMap((length, row) => {
    const position: Player['position'] = row === 0 ? 'Goalkeeper' : row <= Math.floor(formation.length / 2)
      ? 'Back' : formation.length > 2 && row === Math.floor(formation.length / 2) + 1 ? 'Midfield' : 'Forward'
    return Array.from({ length }, (_, column) => ({
      position, row, column, length,
    }))
  })
}

type Details = Pick<Game, 'teamId' | 'sport' | 'opponent' | 'date' | 'venue' | 'competition' | 'rules'>

export function newGame(squad: Squad, details: Details): Game {
  return {
    id: newId(), ...details,
    formation: layouts(details.rules.size)[0],
    available: eligible(squad, details.teamId).map(p => p.id),
    starting: Array(details.rules.size).fill(null),
    plan: [], status: 'upcoming', clock: { period: 1, elapsed: 0, since: null },
    events: [], ratings: {}, manualResult: null,
  }
}

export function resizeGame(game: Game, rules: Rules) {
  if (rules.size !== game.rules.size) {
    game.formation = layouts(rules.size)[0]
    game.starting = Array.from({ length: rules.size }, (_, i) => game.starting[i] ?? null)
  }
  game.rules = rules
}

export function setAvailable(game: Game, ids: string[]) {
  game.available = ids
  game.starting = game.starting.map(id => id && ids.includes(id) ? id : null)
  game.plan = game.plan.filter(p => ids.includes(p.off) && ids.includes(p.on))
}

export function autoPick(game: Game, squad: Squad) {
  const starts = new Map<string, number>()
  for (const past of squad.games) {
    if (past.status !== 'finished' || past.sport !== game.sport) continue
    for (const id of past.starting) if (id) starts.set(id, (starts.get(id) ?? 0) + 1)
  }
  const pool = squad.players.filter(p => game.available.includes(p.id))
    .sort((a, b) => (starts.get(a.id) ?? 0) - (starts.get(b.id) ?? 0) || a.number - b.number)
  const take = (index: number) => index < 0 ? null : pool.splice(index, 1)[0].id
  const picks = slots(game.formation).map(slot => take(pool.findIndex(p => p.position === slot.position)))
  return picks.map(id => id ?? take(pool.length ? 0 : -1))
}

export const duration = (game: Game) => game.rules.periods * game.rules.minutes * 60
export const periodEnd = (game: Game) => game.clock.period * game.rules.minutes * 60

// Store only transitions. Sleep, reloads and switching between matches must not lose time.
function elapsedMs(game: Game, now: number) {
  const { elapsed, since } = game.clock
  const time = elapsed + (since === null ? 0 : Math.max(0, now - since))
  return Math.min(periodEnd(game) * 1000, Math.max(time, (game.events.at(-1)?.at ?? 0) * 1000))
}

export function elapsed(game: Game, now: number) {
  return Math.floor(elapsedMs(game, now) / 1000)
}

export function pause(game: Game, now: number) {
  game.clock.elapsed = elapsedMs(game, now)
  game.clock.since = null
}

export function start(game: Game, now: number) {
  if (game.status === 'finished' || elapsed(game, now) === duration(game)) return
  if (elapsed(game, now) === periodEnd(game)) {
    pause(game, now)
    game.clock.period++
  }
  if (game.clock.since === null) game.clock.since = now
  game.status = 'live'
}

export function setClock(game: Game, seconds: number) {
  const lastEvent = game.events.at(-1)?.at ?? 0
  if (seconds < lastEvent || seconds > duration(game)) throw new Error('Time outside the match timeline.')
  game.clock = {
    period: Math.max(1, Math.ceil(seconds / (game.rules.minutes * 60))),
    elapsed: seconds * 1000,
    since: null,
  }
}

export function finish(game: Game, now: number) {
  pause(game, now)
  game.status = 'finished'
}

export type Lineup = Game['starting']

export function move(lineup: Lineup, slot: number, on: string | null) {
  const previous = on === null ? -1 : lineup.indexOf(on)
  if (previous !== -1) lineup[previous] = lineup[slot]
  lineup[slot] = on
}

export function addTime(seconds: Map<string, number>, lineup: Lineup, delta: number) {
  for (const id of lineup) if (id) seconds.set(id, (seconds.get(id) ?? 0) + delta)
}

export function matchState(game: Game, at: number) {
  const lineup = [...game.starting]
  const seconds = new Map(game.available.map(id => [id, 0]))
  const played = new Set(game.starting.filter(id => id !== null))
  let last = 0
  for (const event of game.events) {
    if (event.type !== 'change') continue
    addTime(seconds, lineup, event.at - last)
    move(lineup, event.slot, event.on)
    if (event.on) played.add(event.on)
    last = event.at
  }
  addTime(seconds, lineup, Math.max(0, at - last))
  return { lineup, seconds, played }
}

export function changePlayer(game: Game, slot: number, on: string | null, now: number, planId?: string) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= game.starting.length) throw new Error('Choose a position on the pitch.')
  if (on && !game.available.includes(on)) throw new Error('That player is not in this match squad.')
  if (game.status === 'upcoming') {
    move(game.starting, slot, on)
    return
  }
  if (game.status !== 'live') throw new Error('This game is finished.')
  const at = elapsed(game, now)
  const { lineup } = matchState(game, at)
  const off = lineup[slot]
  if (off === on) return
  const planned = on && !lineup.includes(on)
    ? game.plan.find(p => p.off === off && p.on === on && (!planId || p.id === planId)) : undefined
  if (planId && !planned) throw new Error('The plan has changed. Check the players and try again.')
  if (planned) game.plan = game.plan.filter(p => p.id !== planned.id)
  game.events.push({ id: newId(), type: 'change', slot, at, off, on, planned })
}

export function undo(game: Game) {
  const event = game.events.pop()
  if (event?.type === 'change' && event.planned) game.plan.push(event.planned)
}

export const statNames: Record<Kind, string> = {
  goal: 'Goal', point: 'Point', two: 'Two-pointer', wide: 'Wide', save: 'Save', tackle: 'Tackle',
}

export function statTypes(rules: Rules): Kind[] {
  if (!rules.scoring) return ['save', 'tackle']
  return rules.twoPointers
    ? ['goal', 'point', 'two', 'wide', 'save', 'tackle']
    : ['goal', 'point', 'wide', 'save', 'tackle']
}

export const emptyScore = (): Score => ({ goal: 0, point: 0, two: 0 })

export function addStat(score: Score, event: MatchEvent) {
  if (event.type === 'stat' && (event.kind === 'goal' || event.kind === 'point' || event.kind === 'two'))
    score[event.kind]++
}

export function scoreboard(game: Game) {
  if (game.manualResult) return game.manualResult
  const scores = { us: emptyScore(), them: emptyScore() }
  for (const event of game.events) if (event.type === 'stat') addStat(scores[event.side], event)
  return scores
}

export const points = (score: Score) => score.point + score.two * 2
export const total = (score: Score, rules: Rules) => score.goal * rules.goalValue + points(score)
export const scoreText = (score: Score) => `${score.goal}-${String(points(score)).padStart(2, '0')}`

export function result(game: Game) {
  if (!game.rules.scoring || game.status !== 'finished') return null
  const { us, them } = scoreboard(game)
  const diff = total(us, game.rules) - total(them, game.rules)
  return diff > 0 ? 'Win' : diff === 0 ? 'Draw' : 'Loss'
}

export function timeText(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}
