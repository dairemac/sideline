import { eligible, lockNumbers, matchPool, newId } from './model.ts'
import type { Game, Kind, MatchEvent, Player, PlayerInfo, Rules, Score, Scores, Squad } from './model.ts'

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
      position,
      x: 50 + (column - (length - 1) / 2) * (length === 2 ? 34 : 84 / length),
      y: 89 - 77 * row / formation.length,
    }))
  })
}

type Details = Pick<Game, 'teamId' | 'sport' | 'opponent' | 'date' | 'venue' | 'competition' | 'rules'>

export function fixtures(games: Game[]) {
  return games.filter(g => g.status !== 'finished').sort((a, b) =>
    Number(b.status === 'live') - Number(a.status === 'live') || a.date.localeCompare(b.date))
}

export function results(games: Game[]) {
  return games.filter(g => g.status === 'finished').sort((a, b) => b.date.localeCompare(a.date))
}

export function newGame(squad: Squad, details: Details): Game {
  return {
    id: newId(), ...details,
    formation: layouts(details.rules.size)[0],
    guests: [], available: eligible(squad, details.teamId).map(p => p.id),
    starting: Array(details.rules.size).fill(null),
    plan: [], status: 'upcoming', clock: { period: 1, elapsed: 0, since: null },
    events: [], ratings: {}, manualResult: null,
  }
}

export function registerPlayers(squad: Squad, players: PlayerInfo[], teamId: string | null) {
  squad.players.push(...players.map(p => ({ ...p, teamId, archived: false })))
  for (const game of squad.games) {
    if (game.status === 'upcoming' && game.teamId === teamId) game.available.push(...players.map(p => p.id))
  }
}

export type PlayerScope = 'game' | 'squad' | 'team'

export function addMatchPlayer(squad: Squad, gameId: string, player: PlayerInfo, scope: PlayerScope) {
  const game = squad.games.find(g => g.id === gameId)
  if (!game || game.status === 'finished') throw new Error('Choose an upcoming or live game.')
  if (scope === 'game') game.guests.push(player)
  else {
    const teamId = scope === 'team' || squad.teams.length === 1 ? game.teamId : null
    registerPlayers(squad, [player], teamId)
  }
  if (!game.available.includes(player.id)) setAvailable(game, [...game.available, player.id], squad)
}

export function resizeGame(game: Game, rules: Rules) {
  if (rules.size !== game.rules.size) {
    game.formation = layouts(rules.size)[0]
    game.starting = Array.from({ length: rules.size }, (_, i) => game.starting[i] ?? null)
  }
  game.rules = rules
}

export function setAvailable(game: Game, ids: string[], squad: Squad) {
  game.available = ids
  game.starting = game.starting.map(id => id && ids.includes(id) ? id : null)
  game.plan = game.plan.filter(p => ids.includes(p.off) && ids.includes(p.on))
  if (game.status === 'live') lockNumbers(squad, game)
}

function fillPositions(places: ReturnType<typeof slots>, pool: Pick<PlayerInfo, 'id' | 'position'>[]) {
  const picks = places.map(slot => {
    const index = pool.findIndex(p => p.position === slot.position)
    return index < 0 ? null : pool.splice(index, 1)[0].id
  })
  return picks.map(id => id ?? pool.shift()?.id ?? null)
}

export function autoPick(game: Game, squad: Squad) {
  const starts = new Map<string, number>()
  for (const past of squad.games) {
    if (past.status !== 'finished' || past.sport !== game.sport) continue
    for (const id of past.starting) if (id) starts.set(id, (starts.get(id) ?? 0) + 1)
  }
  const pool = matchPool(squad, game).filter(p => game.available.includes(p.id))
    .sort((a, b) => (starts.get(a.id) ?? 0) - (starts.get(b.id) ?? 0)
      || (squad.fixedNumbers ? (a.number ?? 0) - (b.number ?? 0) : 0))
  return fillPositions(slots(game.formation), pool)
}

function canCopyFrom(game: Game, source: Game) {
  return game.status === 'upcoming' && game.id !== source.id && game.teamId === source.teamId
    && source.starting.some(Boolean)
}

export function lineupSources(squad: Squad, game: Game) {
  const others = squad.games.filter(source => canCopyFrom(game, source))
  return [...results(others), ...fixtures(others)]
}

export function copyLineup(game: Game, source: Game): Pick<Game, 'formation' | 'starting'> {
  if (!canCopyFrom(game, source)) throw new Error('Choose another starting line-up for this team before throw-in.')
  const starters = source.starting.map(id => id && game.available.includes(id) ? id : null)
  if (game.rules.size === source.rules.size) return { formation: [...source.formation], starting: starters }

  // For a different format, keep the keeper and match outfielders by the roles they actually started in.
  const original = slots(source.formation)
  const pool = starters.flatMap((id, i) => id && i > 0 ? [{ id, position: original[i].position }] : [])
  const outfield = fillPositions(slots(game.formation).slice(1), pool)
  return { formation: [...game.formation], starting: [starters[0], ...outfield] }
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

export function start(game: Game, now: number, squad: Squad) {
  if (game.status === 'finished' || elapsed(game, now) === duration(game)) return
  if (game.status === 'upcoming') lockNumbers(squad, game)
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

export function finish(game: Game, now: number, squad: Squad) {
  if (game.status === 'upcoming') lockNumbers(squad, game)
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

export function recordedScores(game: Game) {
  const scores = { us: emptyScore(), them: emptyScore() }
  for (const event of game.events) if (event.type === 'stat') addStat(scores[event.side], event)
  return scores
}

export function scoreboard(game: Game) {
  return game.manualResult ?? game.scoreCorrection ?? recordedScores(game)
}

export function correctResult(game: Game, scores: Scores) {
  if (game.status !== 'finished' || !game.rules.scoring) throw new Error('Only scored results can be corrected.')
  if (game.manualResult) {
    game.manualResult = scores
    return
  }
  // The editor takes total points, while the log keeps two-pointers separate.
  const recorded = recordedScores(game)
  const matches = (side: keyof Scores) =>
    recorded[side].goal === scores[side].goal && points(recorded[side]) === points(scores[side])
  if (matches('us') && matches('them')) delete game.scoreCorrection
  else game.scoreCorrection = scores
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
