import { addStat, duration, elapsed, emptyScore, matchState, points, scoreboard } from './match.ts'
import { kinds } from './model.ts'
import type { CustomEntry, CustomStat, Game, Kind, ManualStats, Player, Scores, StatCounts, Team } from './model.ts'
import { scoreParts, statPoints, statTypes } from './sports.ts'

export interface PlayerStats extends StatCounts {
  appearances: number
  starts: number
  seconds: number
  timed: boolean
  ratings: number[]
}

export function reportKinds(games: Game[]) {
  const columns = new Set<Kind>()
  for (const game of games) {
    const fields = scoreParts(game)
    if (fields.goal) columns.add('goal')
    if (fields.point) columns.add('point')
    for (const kind of statTypes(game)) columns.add(kind)
  }
  return [...columns]
}

export const timeKnown = (game: Game, id: string) =>
  !game.manualResult || game.manualStats?.players[id]?.minutes !== undefined

// In reports, Points is the weighted total; individual shot/try counts stay available too.
function addCount(row: StatCounts, kind: Kind, amount: number) {
  if (kind !== 'point') row[kind] = (row[kind] ?? 0) + amount
  const value = statPoints[kind]
  if (value) row.point = (row.point ?? 0) + value * amount
}

function addCounts(row: StatCounts, counts: StatCounts) {
  for (const kind of kinds) {
    const amount = counts[kind]
    if (amount !== undefined) addCount(row, kind, amount)
  }
}

export function playerStats(games: Game[], now: number) {
  const stats = new Map<string, PlayerStats>()
  for (const game of games) {
    const { seconds, played } = matchState(game, elapsed(game, now))
    for (const id of game.available) {
      const row: PlayerStats = stats.get(id) ?? {
        appearances: 0, starts: 0, seconds: 0, timed: false, ratings: [],
      }
      if (played.has(id)) {
        row.appearances++
        row.timed ||= timeKnown(game, id)
        if (!game.manualResult) for (const kind of statTypes(game)) addCount(row, kind, 0)
        const manual = game.manualStats?.players[id]
        if (manual) addCounts(row, manual.counts)
      }
      if (game.starting.includes(id)) row.starts++
      row.seconds += seconds.get(id)!
      if (game.ratings[id]) row.ratings.push(game.ratings[id])
      stats.set(id, row)
    }
    for (const e of game.events) {
      if (e.type !== 'stat' || !e.playerId) continue
      addCount(stats.get(e.playerId)!, e.kind, 1)
    }
  }
  return stats
}

export function teamStats(games: Game[]) {
  const totals: StatCounts = {}
  for (const game of games) {
    const row: StatCounts = {}
    if (game.manualStats) {
      addCounts(row, game.manualStats.team.counts)
      for (const line of Object.values(game.manualStats.players)) addCounts(row, line.counts)
    } else if (!game.manualResult) {
      for (const kind of statTypes(game)) addCount(row, kind, 0)
      for (const e of game.events) if (e.type === 'stat' && e.side === 'us') addCount(row, e.kind, 1)
    }
    // An official result can include scores the coach did not attribute to anyone.
    if (game.rules.scoring) {
      const { us } = scoreboard(game)
      const fields = scoreParts(game)
      if (fields.goal) row.goal = us.goal
      if (fields.point) row.point = points(us)
    }
    for (const kind of kinds) {
      const n = row[kind]
      if (n !== undefined) totals[kind] = (totals[kind] ?? 0) + n
    }
  }
  return totals
}

export function average(ratings: number[]) {
  return ratings.length ? ratings.reduce((sum, n) => sum + n, 0) / ratings.length : null
}

export function validStatValue({ values }: CustomStat, value: CustomEntry['value']) {
  switch (values.type) {
    case 'count': return value === 1
    case 'choice': return typeof value === 'string' && values.choices.includes(value)
    case 'number': return typeof value === 'number' && Number.isSafeInteger(value) && value >= values.min && value <= values.max
  }
}

export function validEntry(stat: CustomStat, entry: CustomEntry, lineup: Game['starting']) {
  return stat.id === entry.statId && validStatValue(stat, entry.value)
    && (stat.perPlayer ? entry.playerId !== null && lineup.includes(entry.playerId) : entry.playerId === null)
}

export function manualKinds(game: Game, player: boolean) {
  return statTypes(game).filter(kind => player || (kind !== 'goal' && kind !== 'point'))
}

export function manualProblem(game: Game, stats: ManualStats, scores: Scores, definitions: CustomStat[]) {
  const assigned = emptyScore()
  let minutes = 0
  for (const [id, line] of Object.entries({ ...stats.players, team: stats.team })) {
    const player = id !== 'team'
    if (player && !game.available.includes(id)) return 'Choose a player available for this game.'
    const played = stats.players[id]?.minutes ?? 0
    if (played * 60 > duration(game)) return 'A player cannot play longer than the game.'
    minutes += played
    const allowed = manualKinds(game, player)
    for (const kind of kinds) {
      const amount = line.counts[kind]
      if (amount === undefined) continue
      if (!allowed.includes(kind)) return 'Check the stats against the game’s scoring rules.'
      addStat(assigned, kind, amount)
    }
    const seen = new Set<string>()
    for (const item of line.custom) {
      const stat = definitions.find(s => s.id === item.statId)
      if (!stat || stat.perPlayer !== player || !validStatValue(stat, item.value)
        || (stat.values.type === 'number' && item.amount !== 1)) return 'Check the custom stat, player and value.'
      const key = stat.values.type === 'choice' ? `${stat.id}:${item.value}` : stat.id
      if (seen.has(key)) return 'Enter each stat once per player or team.'
      seen.add(key)
    }
  }
  if (minutes * 60 > duration(game) * game.rules.size) return 'The total playing time exceeds the available minutes.'
  if (assigned.goal > scores.us.goal || points(assigned) > points(scores.us))
    return 'The scoring breakdown exceeds your final score. Check the result and the stats.'
  return ''
}

type RecordedStat = Pick<CustomEntry, 'statId' | 'playerId' | 'value'> & { amount: number }

export function customEntries(game: Game) {
  const entries: RecordedStat[] = []
  for (const e of game.events) if (e.type === 'custom') entries.push({ ...e, amount: 1 })
  if (game.manualStats) {
    for (const item of game.manualStats.team.custom) entries.push({ ...item, playerId: null })
    for (const [playerId, line] of Object.entries(game.manualStats.players)) {
      for (const item of line.custom) entries.push({ ...item, playerId })
    }
  }
  return entries
}

export function customTotals(games: Game[], playerId?: string) {
  const totals = new Map<string, { count: number; sum: number; choices: Map<string, number> }>()
  for (const game of games) {
    for (const event of customEntries(game)) {
      if (playerId !== undefined && playerId !== event.playerId) continue
      const row = totals.get(event.statId) ?? { count: 0, sum: 0, choices: new Map<string, number>() }
      row.count += event.amount
      if (typeof event.value === 'number') row.sum += event.value * event.amount
      else row.choices.set(event.value, (row.choices.get(event.value) ?? 0) + event.amount)
      totals.set(event.statId, row)
    }
  }
  return totals
}

export function balance(players: Player[], teams: Team[], games: Game[], useKeepers = true) {
  const history = playerStats(games.filter(g => g.status === 'finished'), 0)
  const ability = (p: Player) => average(history.get(p.id)?.ratings ?? []) ?? 2
  const groups = teams.map(team => ({ team, total: 0, count: 0, keepers: 0 }))
  const isKeeper = (player: Player) => useKeepers && player.position === 'Goalkeeper'
  const ordered = players.filter(p => !p.archived).sort((a, b) =>
    Number(isKeeper(b)) - Number(isKeeper(a)) || ability(b) - ability(a))
  const assignments = new Map<string, string>()
  for (const player of ordered) {
    const keeper = isKeeper(player)
    groups.sort((a, b) => a.count - b.count || (keeper ? a.keepers - b.keepers : 0) || a.total - b.total)
    const group = groups[0]
    group.count++
    group.total += ability(player)
    if (keeper) group.keepers++
    assignments.set(player.id, group.team.id)
  }
  return assignments
}
