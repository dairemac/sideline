import { timeText } from './match.ts'
import type { Game, Squad } from './model.ts'
import { matchPlayer, teamName } from './model.ts'
import { slots } from './sports.ts'

// Build the public sheet from an allow-list, never by serialising a match.
export function sheetData(squad: Squad, game: Game) {
  const label = (id: string) => {
    const p = matchPlayer(squad, game, id)
    return `${p.number}. ${p.name}`
  }
  const team = squad.teams.find(t => t.id === game.teamId)!
  const coach = squad.coaches.find(c => c.id === team.coachId)
  const bench = game.available.filter(id => !game.starting.includes(id))
  const title = `${teamName(squad, game.teamId)} vs ${game.opponent}`
  const details = [
    [game.sport, game.competition, `${game.rules.size}-a-side`].join(' · '),
    [new Date(game.date).toLocaleDateString('en-IE', { dateStyle: 'full' }), game.date.slice(11), game.venue].filter(Boolean).join(' · '),
    `${game.rules.periods} x ${game.rules.minutes} minutes`,
  ]
  if (coach) details.push(`Coach: ${coach.name}`)
  const starters = slots(game.formation, game.sport).map(({ position }, i) => {
    const id = game.starting[i]
    return `${position} — ${id ? label(id) : 'Open'}`
  })
  const sections = [
    { heading: 'STARTING TEAM', rows: starters },
    { heading: 'SUBSTITUTES', rows: bench.length ? bench.map(label) : ['None'] },
  ]
  if (game.status === 'upcoming' && game.plan.length) {
    sections.push({
      heading: 'PLANNED SUBSTITUTIONS',
      rows: [...game.plan].sort((a, b) => a.at - b.at)
        .map(p => `${timeText(p.at)}  ${label(p.off)} off → ${label(p.on)} on`),
    })
  }
  return { title, details, sections }
}

export type SheetData = ReturnType<typeof sheetData>

export function teamSheet(squad: Squad, game: Game) {
  const { title, details, sections } = sheetData(squad, game)
  return [title, ...details, ...sections.flatMap(s => ['', s.heading, ...s.rows])].join('\n')
}
