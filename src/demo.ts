import { changePlayer, finish, matchState, newGame, setClock, start } from './match.ts'
import { localDate, newId, newSquad, youthRules } from './model.ts'
import type { Game, Player, Workspace } from './model.ts'
import { suggest } from './rotations.ts'

const examplePlayers: [string, Player['position']][] = [
  ['Finn Doyle', 'Goalkeeper'], ['Rory Byrne', 'Back'], ['Anna Kelly', 'Back'], ['Dara Ryan', 'Back'],
  ['Mia Walsh', 'Back'], ['Jack Murphy', 'Back'], ['Noah Burke', 'Back'], ['Aoife King', 'Midfield'],
  ['Cian Flynn', 'Midfield'], ['Evan Daly', 'Forward'], ['Lily Nolan', 'Forward'], ['Oisin Reid', 'Forward'],
  ['Conor Hayes', 'Midfield'], ['Eva Brennan', 'Forward'], ['Sean Quinn', 'Back'], ['Lucy Collins', 'Forward'],
  ['Ben Kennedy', 'Back'], ['Sophie Clarke', 'Any position'],
]

export function demoWorkspace(today = new Date()): Workspace {
  const squad = newSquad('Oakfield U12', 'Gaelic football', 'Royal blue', youthRules)
  squad.demo = true
  squad.coaches = [
    { id: newId(), name: 'Alex Kelly', role: 'Manager' },
    { id: newId(), name: 'Pat Walsh', role: 'Coach' },
  ]
  const team = squad.teams[0]
  team.coachId = squad.coaches[0].id
  squad.players = examplePlayers.map(([name, position]) => ({
    id: newId(), name, number: null, position, teamId: team.id, archived: false,
  }))
  function fixture(opponent: string, offset: number) {
    const date = new Date(today)
    date.setDate(date.getDate() + (6 - date.getDay() || 7) + offset)
    date.setHours(10, 30, 0, 0)
    const game = newGame(squad, {
      date: localDate(date), opponent, sport: squad.sport, competition: 'Go Games',
      venue: 'Oakfield GAA', teamId: team.id, rules: youthRules,
    })
    game.available = game.available.slice(0, 16)
    game.starting = game.available.slice(0, 12)
    game.plan = suggest(game, 0)
    return game
  }
  function complete(game: Game, win: boolean) {
    start(game, 0, squad)
    const scorers = [9, 7, null, 10, null, 8, null, 11, 10, null, 7]
    function applySubs(at: number) {
      for (const sub of game.plan.filter(p => p.at <= at)) {
        setClock(game, sub.at)
        changePlayer(game, matchState(game, sub.at).lineup.indexOf(sub.off), sub.on, 0, sub.id)
      }
    }
    for (const [i, index] of scorers.entries()) {
      const at = 120 * (i + 1)
      applySubs(at)
      game.events.push({
        id: newId(), type: 'stat', at, playerId: index === null ? null : matchState(game, at).lineup[index],
        side: index === null ? 'them' : 'us', kind: (win ? [0, 4, 9] : [2, 4, 6]).includes(i) ? 'goal' : 'point',
      })
    }
    applySubs(1800)
    setClock(game, 1800)
    finish(game, 0, squad)
    game.available.forEach((id, i) => { game.ratings[id] = (i + Number(win)) % 3 === 0 ? 3 : i % 4 ? 2 : 1 })
    return game
  }

  const next = fixture("St Brigid's", 0)
  squad.games = [next, fixture('Lakeview', 7), complete(fixture('Glenmore', -7), true), complete(fixture('Kilvale', -14), false)]
  squad.gameId = next.id
  return { version: 1, squads: [squad], squadId: squad.id }
}
