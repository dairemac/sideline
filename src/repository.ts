import { duration, move, periodEnd } from './match.ts'
import { lockNumbers, workspaceSchema } from './model.ts'
import type { Change, CustomStat, Game, Workspace } from './model.ts'
import { layouts, scoreParts, statTypes } from './sports.ts'
import { manualProblem, validEntry } from './stats.ts'

export interface WorkspaceRepository {
  load(): Promise<Workspace | null>
  save(workspace: Workspace): Promise<void>
}

function unique<T>(list: T[]) {
  return new Set(list).size === list.length
}

function validGame(game: Game, players: Set<string>, customStats: CustomStat[]) {
  const { available, starting, clock, events, plan, ratings, status, jerseyNumbers } = game
  const active = starting.filter(id => id !== null)
  const validChange = (p: Change) => p.at < duration(game) && p.on !== p.off
    && available.includes(p.on) && available.includes(p.off)
  if (!layouts(game.rules.size, game.sport).some(layout => layout.join() === game.formation.join())
    || !unique(game.guests.map(p => p.number).filter(n => n !== null))
    || (jerseyNumbers && (status === 'upcoming' || !unique(Object.values(jerseyNumbers))
      || Object.keys(jerseyNumbers).length !== available.length || !available.every(id => id in jerseyNumbers)))
    || !unique(available) || !available.every(id => players.has(id) || game.guests.some(p => p.id === id))
    || starting.length !== game.rules.size || !unique(active) || !active.every(id => available.includes(id))
    || !plan.every(validChange) || !Object.keys(ratings).every(id => available.includes(id))
    || !unique([...events, ...plan].map(entry => entry.id))
    || clock.period > game.rules.periods || clock.elapsed > periodEnd(game) * 1000
    || clock.elapsed < (clock.period - 1) * game.rules.minutes * 60_000
    || (clock.since !== null && status !== 'live')
    || (status === 'upcoming' && (events.length || clock.elapsed))
    || (game.scoreCorrection && (status !== 'finished' || game.manualResult || !game.rules.scoring))
    || (game.manualResult && (events.length || clock.elapsed))
    || (game.manualStats && (!game.manualResult || manualProblem(game, game.manualStats, game.manualResult, customStats)))
    || (status !== 'finished' && (game.manualResult || Object.keys(ratings).length))) return false

  const scores = game.manualResult ?? game.scoreCorrection
  if (scores) {
    const fields = scoreParts(game)
    if (Object.values(scores).some(score =>
      (!fields.goal && score.goal) || (!fields.point && score.point) || (!fields.two && score.two))) return false
  }

  const lineup = [...starting]
  const allowed = statTypes(game)
  let last = 0
  for (const event of events) {
    if (event.at < last || event.at > periodEnd(game)) return false
    if (event.type === 'change') {
      if (lineup[event.slot] !== event.off || (event.on && !available.includes(event.on))
        || (event.planned && !validChange(event.planned))) return false
      move(lineup, event.slot, event.on)
    }
    if (event.type === 'stat' && (!allowed.includes(event.kind)
      || (event.playerId && (event.side !== 'us' || !lineup.includes(event.playerId))))) return false
    if (event.type === 'custom') {
      const stat = customStats.find(s => s.id === event.statId)
      if (!stat || game.manualResult || !validEntry(stat, event, lineup)) return false
    }
    last = event.at
  }
  return clock.since !== null || last <= Math.floor(clock.elapsed / 1000)
}

export function parseBackup(text: string): Workspace {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error('This file is not valid JSON.')
    throw error
  }
  const parsed = workspaceSchema.safeParse(raw)
  if (!parsed.success) throw new Error('This is not a supported Sideline backup. Check the file and version.')
  const data = parsed.data
  const valid = unique(data.squads.map(s => s.id))
    && (data.squads.length ? data.squads.some(s => s.id === data.squadId) : data.squadId === null)
    && data.squads.every(s => {
      const ids = new Set(s.players.map(p => p.id))
      const hasTeam = (id: string) => s.teams.some(t => t.id === id)
      const guests = s.games.flatMap(g => g.guests)
      const active = s.players.filter(p => !p.archived)
      return unique([...s.players, ...s.teams, ...s.coaches, ...s.games, ...s.customStats, ...guests].map(item => item.id))
        && unique(s.customStats.map(stat => stat.name.toLowerCase()))
        && unique(active.map(p => p.number).filter(n => n !== null))
        && (!s.fixedNumbers || active.every(p => p.number !== null))
        && s.players.every(p => p.teamId === null ? s.teams.length > 1 : hasTeam(p.teamId))
        && s.teams.every(t => !t.coachId || s.coaches.some(c => c.id === t.coachId))
        && (!s.gameId || s.games.some(g => g.id === s.gameId))
        && s.games.every(g => hasTeam(g.teamId) && validGame(g, ids, s.customStats)
          && (g.status === 'finished' || g.guests.every(guest => guest.number === null ? !s.fixedNumbers :
            !s.players.some(p => (!p.archived || g.available.includes(p.id)) && p.number === guest.number))))
    })
  if (!valid) throw new Error('This backup contains inconsistent teams, players or match records.')
  // Before per-game numbering, the squad's saved numbers were the match record.
  for (const squad of data.squads) {
    for (const game of squad.games) {
      if (game.status !== 'upcoming' && !game.jerseyNumbers)
        lockNumbers({ ...squad, fixedNumbers: squad.players.every(p => p.number !== null) }, game)
    }
  }
  return data
}
