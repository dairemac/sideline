import { z } from 'zod'

export const sports = ['Gaelic football', 'Hurling', 'Camogie', "Ladies' football", 'Soccer', 'Rugby', 'Basketball'] as const
export const positions = [
  'Any position', 'Goalkeeper', 'Back', 'Midfield', 'Forward', 'Defender', 'Midfielder',
  'Prop', 'Hooker', 'Lock', 'Flanker', 'Number 8', 'Scrum-half', 'Fly-half', 'Wing', 'Centre', 'Full-back',
  'Point guard', 'Shooting guard', 'Small forward', 'Power forward',
] as const
export const kits = ['Royal blue', 'Green', 'Maroon', 'Red', 'Sky blue', 'Gold', 'Black', 'Purple', 'White'] as const
export const hoopDirections = ['Horizontal', 'Vertical'] as const
export const maxHoops = 12
export const nameFormats = ['First only', 'Surname only', 'First + surname', 'First + surname initial', 'First initial + surname'] as const
export const fullName = 'First + surname'
export const kinds = [
  'goal', 'point', 'two', 'wide', 'save', 'tackle', 'assist', 'shot',
  'try', 'conversion', 'penalty', 'drop', 'penaltyTry', 'turnover',
  'freeThrow', 'three', 'rebound', 'steal', 'block',
] as const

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

const playerInfo = z.object({
  id, name,
  number: z.int().min(1).max(99).nullable().default(null),
  position: z.enum(positions),
})
const player = playerInfo.extend({
  teamId: id.nullable(),
  archived: z.boolean(),
})

const coach = z.object({ id, name, role: name })
const team = z.object({ id, name, coachId: id.nullable() })
export const customStatSchema = z.object({
  id, name,
  perPlayer: z.boolean(),
  archived: z.boolean(),
  values: z.discriminatedUnion('type', [
    z.object({ type: z.literal('count') }),
    z.object({
      type: z.literal('choice'),
      choices: z.array(name).min(1, 'Enter at least one valid value.')
        .refine(list => new Set(list.map(value => value.toLowerCase())).size === list.length,
          'Each choice must be different.'),
    }),
    z.object({ type: z.literal('number'), min: z.int(), max: z.int() })
      .refine(range => range.min <= range.max, 'The maximum must be at least the minimum.'),
  ]),
})
const change = z.object({ id, at: count, off: id, on: id })
const event = z.discriminatedUnion('type', [
  z.object({
    id, at: count, type: z.literal('stat'), side: z.enum(['us', 'them']),
    kind: z.enum(kinds), playerId: id.nullable(),
  }),
  z.object({
    id, at: count, type: z.literal('custom'), statId: id,
    playerId: id.nullable(), value: z.union([name, z.int()]),
  }),
  z.object({
    id, at: count, type: z.literal('change'), slot: count,
    off: id.nullable(), on: id.nullable(), planned: change.optional(),
  }),
  z.object({ id, at: count, type: z.literal('note'), text: z.string().trim().min(1).max(500) }),
])

const score = z.object({ goal: count, point: count, two: count })
const scores = z.object({ us: score, them: score })
const manualLine = z.object({
  counts: z.partialRecord(z.enum(kinds), count.max(999)),
  custom: z.array(z.object({
    statId: id, value: z.union([name, z.int()]), amount: count.max(999),
  })),
})
export const manualStatsSchema = z.object({
  team: manualLine,
  players: z.record(id, manualLine.extend({ minutes: count.optional() })),
})
const game = z.object({
  id,
  teamId: id,
  sport: z.enum(sports),
  opponent: name,
  date: z.iso.datetime({ local: true, precision: -1 }),
  venue: z.string().trim().max(80),
  competition: name,
  rules,
  formation: z.array(count.positive().max(4)).min(1).max(6),
  guests: z.array(playerInfo).default([]),
  jerseyNumbers: z.record(id, z.int().positive()).optional(),
  available: z.array(id),
  starting: z.array(id.nullable()),
  plan: z.array(change),
  status: z.enum(['upcoming', 'live', 'finished']),
  clock: z.object({ period: count.positive(), elapsed: count, since: count.nullable() }),
  events: z.array(event),
  ratings: z.record(id, rating),
  manualResult: scores.nullable(),
  manualStats: manualStatsSchema.optional(),
  scoreCorrection: scores.optional(),
})

const squad = z.object({
  id, name,
  sport: z.enum(sports),
  kit: z.enum(kits),
  fixedNumbers: z.boolean().default(false),
  nameFormat: z.enum(nameFormats).default(fullName),
  hoops: z.object({
    direction: z.enum(hoopDirections),
    count: z.int().min(1).max(maxHoops),
    colour: z.enum(kits),
  }).nullable().default(null),
  defaults: rules,
  demo: z.boolean(),
  players: z.array(player),
  coaches: z.array(coach),
  teams: z.array(team).min(1),
  customStats: z.array(customStatSchema).default([]),
  games: z.array(game),
  gameId: id.nullable(),
}).refine(s => s.hoops?.colour !== s.kit, 'Choose a different colour for the hoops.')

export const workspaceSchema = z.object({
  version: z.literal(1),
  squadId: id.nullable(),
  squads: z.array(squad),
})

export type Rules = z.infer<typeof rules>
export type Sport = typeof sports[number]
export type ManualStats = z.infer<typeof manualStatsSchema>
export type ManualPlayer = ManualStats['players'][string]
export type StatCounts = ManualPlayer['counts']
export type PlayerInfo = z.infer<typeof playerInfo>
export type Player = z.infer<typeof player>
export type Coach = z.infer<typeof coach>
export type Team = z.infer<typeof team>
export type CustomStat = z.infer<typeof customStatSchema>
export type Change = z.infer<typeof change>
export type MatchEvent = z.infer<typeof event>
export type CustomEntry = Extract<MatchEvent, { type: 'custom' }>
export type Score = z.infer<typeof score>
export type Scores = z.infer<typeof scores>
export type Game = z.infer<typeof game>
export type Squad = z.infer<typeof squad>
export type Workspace = z.infer<typeof workspaceSchema>
export type Rating = z.infer<typeof rating>
export type Kind = typeof kinds[number]
export type Edit<T> = (fn: (draft: T) => void) => void

export const newId = () => crypto.randomUUID()
export const youthRules: Rules = { size: 12, periods: 2, minutes: 15, goalValue: 3, scoring: true, twoPointers: false }

export function newSquad(name: string, sport: Squad['sport'], kit: Squad['kit'], defaults: Rules, hoops: Squad['hoops'] = null): Squad {
  return {
    id: newId(), name, sport, kit, hoops, defaults, demo: false, fixedNumbers: false, nameFormat: fullName,
    players: [], coaches: [], teams: [{ id: newId(), name, coachId: null }], customStats: [], games: [], gameId: null,
  }
}

export function localDate(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function teamName(squad: Squad, teamId: string | null) {
  if (teamId === null) return 'Squad only'
  return squad.teams.find(team => team.id === teamId)!.name
}

export function playerById(squad: Squad, playerId: string) {
  return squad.players.find(player => player.id === playerId)!
}

export function playerName({ nameFormat }: Pick<Squad, 'nameFormat'>, player: Pick<PlayerInfo, 'name'>) {
  const [first, ...family] = player.name.trim().split(/\s+/)
  if (!family.length) return first
  const surname = family.join(' ')
  const initial = (word: string) => `${[...word.normalize('NFC')][0]}.`
  switch (nameFormat) {
    case 'First only': return first
    case 'Surname only': return surname
    case 'First + surname': return `${first} ${surname}`
    case 'First + surname initial': return `${first} ${initial(surname)}`
    case 'First initial + surname': return `${initial(first)} ${surname}`
  }
}

export function rosterLabel(squad: Squad, player: PlayerInfo) {
  const prefix = squad.fixedNumbers && player.number !== null ? `#${player.number} ` : ''
  return prefix + playerName(squad, player)
}

function positionNumber(game: Game, id: string) {
  const slot = game.starting.indexOf(id)
  if (slot >= 0) return slot + 1
  const bench = game.available.filter(p => !game.starting.includes(p)).indexOf(id)
  return bench < 0 ? null : game.rules.size + bench + 1
}

export function matchPlayer(squad: Squad, game: Game, playerId: string): Player | PlayerInfo {
  const player = game.guests.find(p => p.id === playerId) ?? playerById(squad, playerId)
  const number = game.jerseyNumbers?.[playerId] ?? (squad.fixedNumbers ? player.number : positionNumber(game, playerId))
  return { ...player, number, name: playerName(squad, player) }
}

// A player's shirt stays with them after throw-in, even if the bench or squad settings change.
export function lockNumbers(squad: Squad, game: Game) {
  const numbers: Record<string, number> = {}
  const used = new Set<number>()
  for (const id of game.available) {
    const locked = game.jerseyNumbers?.[id]
    if (locked) {
      numbers[id] = locked
      used.add(locked)
    }
  }
  let next = game.rules.size + 1
  for (const id of game.available) {
    if (numbers[id]) continue
    let number = matchPlayer(squad, game, id).number
    if (number === null || used.has(number)) {
      while (used.has(next)) next++
      number = next++
    }
    numbers[id] = number
    used.add(number)
  }
  game.jerseyNumbers = numbers
}

export function matchPool(squad: Squad, game: Game): (Player | PlayerInfo)[] {
  return [...squad.players.filter(p => !p.archived || game.available.includes(p.id)), ...game.guests]
}

export function eligible(squad: Squad, teamId: string) {
  return squad.players.filter(player => player.teamId === teamId && !player.archived)
}

export function usedNumbers(squad: Squad, matchOnly?: Game, exceptId?: string) {
  const games = matchOnly ? [matchOnly] : squad.games.filter(g => g.status !== 'finished')
  const active = new Set(games.flatMap(g => g.available))
  const roster = squad.players.filter(p => p.id !== exceptId && (!p.archived || active.has(p.id)))
  return new Set([...roster, ...games.flatMap(g => g.guests)].map(p => p.number).filter(n => n !== null))
}

export function nextNumber(used: ReadonlySet<number>) {
  for (let n = 1; n <= 99; n++) if (!used.has(n)) return n
  return null
}

export function enableFixedNumbers(squad: Squad) {
  function assign(players: PlayerInfo[], used: Set<number>) {
    for (const p of players) {
      if (p.number !== null) continue
      const number = nextNumber(used)
      if (number === null) return false
      p.number = number
      used.add(number)
    }
    return true
  }
  if (!assign(squad.players.filter(p => !p.archived), usedNumbers(squad))) return false
  for (const game of squad.games) {
    if (game.status !== 'finished' && !assign(game.guests, usedNumbers(squad, game))) return false
  }
  squad.fixedNumbers = true
  return true
}
