import { slots, timeText } from './match.ts'
import type { Game, Squad } from './model.ts'
import { playerById, teamName } from './model.ts'

// Build the public sheet from an allow-list, never by serialising a match.
export function teamSheet(squad: Squad, game: Game) {
  const label = (id: string) => {
    const p = playerById(squad, id)
    return `${p.number}. ${p.name}`
  }
  const team = squad.teams.find(t => t.id === game.teamId)!
  const coach = squad.coaches.find(c => c.id === team.coachId)
  const bench = game.available.filter(id => !game.starting.includes(id))
  const lines = [
    `${teamName(squad, game.teamId)} vs ${game.opponent}`,
    [game.sport, game.competition, `${game.rules.size}-a-side`].join(' · '),
    [new Date(game.date).toLocaleDateString('en-IE', { dateStyle: 'full' }), game.date.slice(11), game.venue].filter(Boolean).join(' · '),
    `${game.rules.periods} x ${game.rules.minutes} minutes`,
  ]
  if (coach) lines.push(`Coach: ${coach.name}`)
  lines.push('', 'STARTING TEAM', ...slots(game.formation).map(({ position }, i) => {
    const id = game.starting[i]
    return `${position} — ${id ? label(id) : 'Open'}`
  }))
  lines.push('', 'SUBSTITUTES', ...(bench.length ? bench.map(label) : ['None']))
  if (game.status === 'upcoming' && game.plan.length) {
    lines.push('', 'PLANNED SUBSTITUTIONS', ...[...game.plan].sort((a, b) => a.at - b.at)
      .map(p => `${timeText(p.at)}  ${label(p.off)} off → ${label(p.on)} on`))
  }
  return lines.join('\n')
}
