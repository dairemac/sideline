import { z } from 'zod'

export const sports = ['Gaelic football', 'Hurling', 'Camogie', "Ladies' football"] as const
export const positions = ['Any position', 'Goalkeeper', 'Back', 'Midfield', 'Forward'] as const
export const kits = ['Royal blue', 'Green', 'Maroon', 'Red', 'Sky blue', 'Gold', 'Black', 'Purple'] as const
export const kinds = ['goal', 'point', 'two', 'wide', 'save', 'tackle'] as const

const id = z.uuid()
const name = z.string().trim().min(1).max(80)
const count = z.int().nonnegative()
const rating = z.union([z.literal(1), z.literal(2), z.literal(3)])

const rules = z.object({
  size: z.int().min(3).max(15),
  periods: z.int().min(1).max(6),
  minutes: z.int().min(1).max(60),
  scoring: z.boolean(),
  goalValue: z.int().min(1).max(5),
  twoPointers: z.boolean(),
})

const player = z.object({
  id, name,
  number: z.int().min(1).max(99),
  position: z.enum(positions),
  teamId: id,
  archived: z.boolean(),
})

const coach = z.object({ id, name, role: name })
const team = z.object({ id, name, coachId: id.nullable() })
const change = z.object({ id, at: count, off: id, on: id })
const event = z.discriminatedUnion('type', [
  z.object({
    id, at: count, type: z.literal('stat'), side: z.enum(['us', 'them']),
    kind: z.enum(kinds), playerId: id.nullable(),
  }),
  z.object({
    id, at: count, type: z.literal('change'), slot: count,
    off: id.nullable(), on: id.nullable(), planned: change.optional(),
  }),
  z.object({ id, at: count, type: z.literal('note'), text: z.string().trim().min(1).max(500) }),
])

const score = z.object({ goal: count, point: count, two: count })
const game = z.object({
  id,
  teamId: id,
  sport: z.enum(sports),
  opponent: name,
  date: z.iso.datetime({ local: true, precision: -1 }),
  venue: z.string().trim().max(80),
  competition: name,
  rules,
  formation: z.array(count.positive().max(4)).min(1).max(5),
  available: z.array(id),
  starting: z.array(id.nullable()),
  plan: z.array(change),
  status: z.enum(['upcoming', 'live', 'finished']),
  clock: z.object({ period: count.positive(), elapsed: count, since: count.nullable() }),
  events: z.array(event),
  ratings: z.record(id, rating),
  manualResult: z.object({ us: score, them: score }).nullable(),
})

const squad = z.object({
  id, name,
  sport: z.enum(sports),
  kit: z.enum(kits),
  defaults: rules,
  demo: z.boolean(),
  players: z.array(player),
  coaches: z.array(coach),
  teams: z.array(team).min(1),
  games: z.array(game),
  gameId: id.nullable(),
})

export const workspaceSchema = z.object({
  version: z.literal(1),
  squadId: id.nullable(),
  squads: z.array(squad),
})

export type Rules = z.infer<typeof rules>
export type Player = z.infer<typeof player>
export type Coach = z.infer<typeof coach>
export type Team = z.infer<typeof team>
export type Change = z.infer<typeof change>
export type MatchEvent = z.infer<typeof event>
export type Score = z.infer<typeof score>
export type Game = z.infer<typeof game>
export type Squad = z.infer<typeof squad>
export type Workspace = z.infer<typeof workspaceSchema>
export type Rating = z.infer<typeof rating>
export type Kind = typeof kinds[number]
export type Edit<T> = (fn: (draft: T) => void) => void

export const newId = () => crypto.randomUUID()
export const youthRules: Rules = { size: 12, periods: 2, minutes: 15, goalValue: 3, scoring: true, twoPointers: false }

export function newSquad(name: string, sport: Squad['sport'], kit: Squad['kit'], defaults: Rules): Squad {
  return {
    id: newId(), name, sport, kit, defaults, demo: false,
    players: [], coaches: [], teams: [{ id: newId(), name, coachId: null }], games: [], gameId: null,
  }
}

export function localDate(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function teamName(squad: Squad, teamId: string) {
  return squad.teams.find(team => team.id === teamId)!.name
}

export function playerById(squad: Squad, playerId: string) {
  return squad.players.find(player => player.id === playerId)!
}

export function eligible(squad: Squad, teamId: string) {
  return squad.players.filter(player => player.teamId === teamId && !player.archived)
}

export function nextNumber(players: Player[]) {
  const used = new Set(players.filter(p => !p.archived).map(p => p.number))
  for (let n = 1; n <= 99; n++) if (!used.has(n)) return n
  return null
}
