import { addStat, elapsed, emptyScore, matchState } from './match.ts'
import type { Game, Player, Score, Team } from './model.ts'

export interface PlayerStats extends Score {
  appearances: number
  starts: number
  seconds: number
  wide: number
  save: number
  tackle: number
  ratings: number[]
}

export function playerStats(games: Game[], now: number) {
  const stats = new Map<string, PlayerStats>()
  for (const game of games) {
    const { seconds, played } = matchState(game, elapsed(game, now))
    for (const id of game.available) {
      const row: PlayerStats = stats.get(id) ?? {
        appearances: 0, starts: 0, seconds: 0, wide: 0, save: 0, tackle: 0, ratings: [], ...emptyScore(),
      }
      if (played.has(id)) row.appearances++
      if (game.starting.includes(id)) row.starts++
      row.seconds += seconds.get(id)!
      if (game.ratings[id]) row.ratings.push(game.ratings[id])
      stats.set(id, row)
    }
    for (const e of game.events) {
      if (e.type !== 'stat' || !e.playerId) continue
      const row = stats.get(e.playerId)!
      if (e.kind === 'wide' || e.kind === 'tackle' || e.kind === 'save') row[e.kind]++
      else addStat(row, e)
    }
  }
  return stats
}

export function average(ratings: number[]) {
  return ratings.length ? ratings.reduce((sum, n) => sum + n, 0) / ratings.length : null
}

export function balance(players: Player[], teams: Team[], games: Game[]) {
  const history = playerStats(games.filter(g => g.status === 'finished'), 0)
  const ability = (p: Player) => average(history.get(p.id)?.ratings ?? []) ?? 2
  const groups = teams.map(team => ({ team, total: 0, count: 0, keepers: 0 }))
  const ordered = players.filter(p => !p.archived).sort((a, b) =>
    Number(b.position === 'Goalkeeper') - Number(a.position === 'Goalkeeper') || ability(b) - ability(a))
  const assignments = new Map<string, string>()
  for (const player of ordered) {
    const keeper = player.position === 'Goalkeeper'
    groups.sort((a, b) => a.count - b.count || (keeper ? a.keepers - b.keepers : 0) || a.total - b.total)
    const group = groups[0]
    group.count++
    group.total += ability(player)
    if (keeper) group.keepers++
    assignments.set(player.id, group.team.id)
  }
  return assignments
}
