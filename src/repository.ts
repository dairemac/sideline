import { duration, layouts, move, periodEnd, statTypes } from './match.ts'
import { workspaceSchema } from './model.ts'
import type { Change, Game, Workspace } from './model.ts'

export interface WorkspaceRepository {
  load(): Promise<Workspace | null>
  save(workspace: Workspace): Promise<void>
}

function unique<T>(list: T[]) {
  return new Set(list).size === list.length
}

function validGame(game: Game, players: Set<string>) {
  const { available, starting, clock, events, plan, ratings, status } = game
  const active = starting.filter(id => id !== null)
  const validChange = (p: Change) => p.at < duration(game) && p.on !== p.off
    && available.includes(p.on) && available.includes(p.off)
  if (!layouts(game.rules.size).some(layout => layout.join() === game.formation.join())
    || !unique(available) || !available.every(id => players.has(id))
    || starting.length !== game.rules.size || !unique(active) || !active.every(id => available.includes(id))
    || !plan.every(validChange) || !Object.keys(ratings).every(id => available.includes(id))
    || !unique([...events, ...plan].map(entry => entry.id))
    || clock.period > game.rules.periods || clock.elapsed > periodEnd(game) * 1000
    || clock.elapsed < (clock.period - 1) * game.rules.minutes * 60_000
    || (clock.since !== null && status !== 'live')
    || (status === 'upcoming' && (events.length || clock.elapsed))
    || (status !== 'finished' && (game.manualResult || Object.keys(ratings).length))) return false

  const lineup = [...starting]
  let last = 0
  for (const event of events) {
    if (event.at < last || event.at > periodEnd(game)) return false
    if (event.type === 'change') {
      if (lineup[event.slot] !== event.off || (event.on && !available.includes(event.on))
        || (event.planned && !validChange(event.planned))) return false
      move(lineup, event.slot, event.on)
    }
    if (event.type === 'stat' && (!statTypes(game.rules).includes(event.kind)
      || (event.playerId && (event.side !== 'us' || !lineup.includes(event.playerId))))) return false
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
      return unique([...s.players, ...s.teams, ...s.coaches, ...s.games].map(item => item.id))
        && unique(s.players.filter(p => !p.archived).map(p => p.number))
        && s.players.every(p => hasTeam(p.teamId))
        && s.teams.every(t => !t.coachId || s.coaches.some(c => c.id === t.coachId))
        && (!s.gameId || s.games.some(g => g.id === s.gameId))
        && s.games.every(g => hasTeam(g.teamId) && validGame(g, ids))
    })
  if (!valid) throw new Error('This backup contains inconsistent teams, players or match records.')
  return data
}
