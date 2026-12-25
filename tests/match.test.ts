import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demoWorkspace } from '../src/demo.ts'
import {
  autoPick, changePlayer, duration, elapsed, finish, layouts, matchState, pause, result, scoreboard,
  scoreText, setAvailable, setClock, start, total, undo,
} from '../src/match.ts'
import { newId } from '../src/model.ts'
import { parseBackup } from '../src/repository.ts'
import { forecast, suggest } from '../src/rotations.ts'
import { teamSheet } from '../src/sheet.ts'
import { balance, playerStats } from '../src/stats.ts'

test('equal time covers all players within one second for different team and bench sizes', () => {
  const game = demoWorkspace().squads[0].games[0]
  for (let size = 3; size <= 15; size++) {
    for (let extra = 1; extra <= 15; extra++) {
      game.rules = { ...game.rules, size }
      game.formation = layouts(size)[0]
      game.available = Array.from({ length: size + extra }, () => newId())
      game.starting = game.available.slice(0, size)
      game.plan = suggest(game, 0)
      const { seconds, invalid } = forecast(game, 0)
      assert.equal(invalid.size, 0)
      const target = duration(game) * size / game.available.length
      for (const time of seconds.values()) assert.ok(Math.abs(time - target) < 1, `${size} a side, ${extra} substitutes`)
      assert.equal([...seconds.values()].reduce((a, b) => a + b), size * duration(game))
    }
  }
})

test('a suspended game stops at the break and resumes independently of a parallel game', () => {
  const workspace = demoWorkspace()
  const [first, second] = workspace.squads[0].games
  start(first, 10_000)
  start(second, 40_000)
  pause(second, 61_750)
  const [a, b] = parseBackup(JSON.stringify(workspace)).squads[0].games
  assert.equal(elapsed(a, 1_500_000), 900)
  assert.equal(elapsed(b, 1_500_000), 21)
  start(a, 1_500_000)
  start(b, 1_500_000)
  assert.equal(elapsed(a, 1_500_300), 900)
  assert.equal(elapsed(b, 1_500_300), 22)
  finish(a, 1_555_000)
  assert.equal(elapsed(a, 2_000_000), 955)
  assert.equal(elapsed(b, 2_000_000), 521)
})

test('equal-time replanning credits minutes already played and compensates for missed changes', () => {
  const game = demoWorkspace().squads[0].games[0]
  game.plan = suggest(game, 300)
  assert.deepEqual(new Set(forecast(game, 300).seconds.values()), new Set([1350]))
  game.plan = suggest(game, 600)
  const { seconds } = forecast(game, 600)
  for (const id of game.available) {
    // The four subs can now play at most 20 minutes. The others split the remaining time.
    assert.equal(seconds.get(id), game.starting.includes(id) ? 1400 : 1200)
  }
})

test('auto-pick prioritises fewer starts within a preferred position and honours availability', () => {
  const squad = demoWorkspace().squads[0]
  const game = squad.games[0]
  const [keeper, back] = squad.players
  const reserve = squad.players[14]
  const picks = autoPick(game, squad)
  assert.equal(picks[0], keeper.id)
  assert.ok(picks.slice(1, 7).includes(reserve.id))
  setAvailable(game, game.available.filter(id => id !== reserve.id))
  const revised = autoPick(game, squad)
  assert.ok(!revised.includes(reserve.id))
  assert.ok(revised.includes(back.id))
})

test('late confirmations, position swaps and undo credit only actual playing time', () => {
  const game = demoWorkspace().squads[0].games[0]
  const change = game.plan[0]
  start(game, 1000)
  changePlayer(game, 0, game.starting[1], 10_000)
  assert.ok(matchState(game, change.at + 5).lineup.includes(change.off))
  const slot = matchState(game, 500).lineup.indexOf(change.off)
  changePlayer(game, slot, change.on, 501_000, change.id)
  assert.ok(!game.plan.some(p => p.id === change.id))
  const state = matchState(game, 610)
  assert.equal(state.seconds.get(change.off), 500)
  assert.equal(state.seconds.get(change.on), 110)
  assert.throws(() => setClock(game, 499), /outside/)
  undo(game)
  assert.ok(game.plan.some(p => p.id === change.id))
  assert.equal(matchState(game, 610).seconds.get(change.off), 610)
  assert.equal(matchState(game, 610).seconds.get(change.on), 0)
})

test('unexpected subs flag stale plans, and replanning preserves the past', () => {
  const game = demoWorkspace().squads[0].games[0]
  const first = game.plan[0]
  start(game, 0)
  changePlayer(game, 1, first.on, 60_000)
  assert.ok(forecast(game, 60).invalid.has(first.id))
  const past = matchState(game, 300)
  game.plan = suggest(game, 300, 300)
  assert.ok(game.plan.length > 0)
  assert.ok(game.plan.every(p => p.at > 300 && p.at % 300 === 0))
  assert.deepEqual(matchState(game, 300), past)
  assert.equal(forecast(game, 300).invalid.size, 0)
  assert.ok(forecast(game, 300).seconds.get(game.starting[1]!)! >= 60)
})

test('youth goal values, two-pointers, participation and per-game ratings are independent', () => {
  const game = demoWorkspace().squads[0].games[0]
  game.rules = { ...game.rules, twoPointers: true, goalValue: 2 }
  const [playerId, bench] = [game.available[0], game.available.at(-1)!]
  start(game, 0)
  for (const kind of ['goal', 'two', 'two', 'point', 'wide'] as const) {
    game.events.push({ type: 'stat', kind, id: newId(), at: 15, playerId, side: 'us' })
  }
  game.events.push({ type: 'stat', kind: 'goal', id: newId(), at: 25, playerId: null, side: 'them' })
  finish(game, 60_000)
  game.ratings[playerId] = 3
  assert.equal(scoreText(scoreboard(game).us), '1-05')
  assert.equal(total(scoreboard(game).us, game.rules), 7)
  assert.equal(result(game), 'Win')
  const stats = playerStats([game], 0)
  assert.equal(stats.get(playerId)?.wide, 1)
  assert.equal(stats.get(playerId)?.seconds, 60)
  assert.deepEqual(stats.get(playerId)?.ratings, [3])
  assert.equal(stats.get(bench)?.appearances, 0)
  game.rules.scoring = false
  assert.equal(result(game), null)
})

test('balanced teams split goalkeepers and exclude archived players', () => {
  const squad = demoWorkspace().squads[0]
  const [first, second, last] = squad.players
  second.position = 'Goalkeeper'
  last.archived = true
  squad.teams.push({ id: newId(), name: 'Blue', coachId: null })
  const preview = balance(squad.players, squad.teams, squad.games)
  assert.notEqual(preview.get(first.id), preview.get(second.id))
  assert.equal(preview.has(last.id), false)
  const counts = squad.teams.map(t => [...preview.values()].filter(id => id === t.id).length)
  assert.deepEqual(counts.sort(), [8, 9])
})

test('backup rejects broken references, invalid ratings and inconsistent rosters', () => {
  const data = demoWorkspace()
  const game = data.squads[0].games[0]
  const restore = () => parseBackup(JSON.stringify(data))
  assert.equal(restore().squads[0].games.length, 4)
  const absent = game.available[0]
  setAvailable(game, game.available.slice(1))
  assert.ok(!restore().squads[0].games[0].plan.some(p => p.off === absent || p.on === absent))
  game.starting[0] = game.starting[1]
  assert.throws(restore, /inconsistent/)
  game.starting[0] = null
  game.teamId = newId()
  assert.throws(restore, /inconsistent/)
  const invalid = JSON.stringify(demoWorkspace(), (key, value) => key === 'ratings' ? { [newId()]: 4 } : value)
  assert.throws(() => parseBackup(invalid), /supported/)
})

test('shared team sheets omit private notes, ratings and unavailable children', () => {
  const squad = demoWorkspace().squads[0]
  const game = squad.games[2]
  game.events.push({ id: newId(), type: 'note', at: 1750, text: 'Private coaching note' })
  const sheet = teamSheet(squad, game)
  assert.match(sheet, /STARTING TEAM/)
  assert.match(sheet, /SUBSTITUTES/)
  assert.doesNotMatch(sheet, /Private coaching note|rating|Sophie Clarke/i)
  assert.ok(!sheet.includes(game.id))
})
