import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demoWorkspace } from '../src/demo.ts'
import {
  addMatchPlayer, autoPick, changePlayer, copyLineup, correctResult, duration, elapsed, emptyScore, finish, layouts,
  lineupSources, matchState, pause, resizeGame, result, scoreboard, scoreText, setAvailable, setClock, start, total, undo,
} from '../src/match.ts'
import { enableFixedNumbers, matchPlayer, newId, nextNumber, playerName, usedNumbers } from '../src/model.ts'
import type { CustomEntry, CustomStat } from '../src/model.ts'
import { parseBackup } from '../src/repository.ts'
import { forecast, suggest } from '../src/rotations.ts'
import { teamSheet } from '../src/sheet.ts'
import { balance, customTotals, playerStats } from '../src/stats.ts'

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
  const squad = workspace.squads[0]
  const [first, second] = squad.games
  start(first, 10_000, squad)
  start(second, 40_000, squad)
  pause(second, 61_750)
  const restored = parseBackup(JSON.stringify(workspace)).squads[0]
  const [a, b] = restored.games
  assert.equal(elapsed(a, 1_500_000), 900)
  assert.equal(elapsed(b, 1_500_000), 21)
  start(a, 1_500_000, restored)
  start(b, 1_500_000, restored)
  assert.equal(elapsed(a, 1_500_300), 900)
  assert.equal(elapsed(b, 1_500_300), 22)
  finish(a, 1_555_000, restored)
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
  setAvailable(game, game.available.filter(id => id !== reserve.id), squad)
  const revised = autoPick(game, squad)
  assert.ok(!revised.includes(reserve.id))
  assert.ok(revised.includes(back.id))
})

test('copy offers this team’s last start first, not its final positions, and respects current availability', () => {
  const data = demoWorkspace()
  const squad = data.squads[0]
  const [target, fixture, recent, older] = squad.games
  const other = { ...recent, id: newId(), teamId: newId() }
  squad.teams.push({ id: other.teamId, name: 'Blue', coachId: null })
  const empty = { ...structuredClone(fixture), id: newId(), starting: fixture.starting.map(() => null) }
  squad.games = [other, older, empty, target, fixture, recent]
  assert.deepEqual(lineupSources(squad, target), [recent, older, fixture])
  assert.throws(() => copyLineup(target, other), /another starting line-up/)
  assert.throws(() => copyLineup(target, target), /another starting line-up/)
  assert.throws(() => copyLineup(older, recent), /before throw-in/)
  start(fixture, 0, squad)
  assert.throws(() => copyLineup(fixture, recent), /before throw-in/)
  assert.ok(lineupSources(squad, target).includes(fixture))
  setAvailable(target, target.available.slice(1), squad)
  target.starting.fill(null)
  target.formation = layouts(12)[1]
  const before = structuredClone(target)
  const original = structuredClone(recent)
  const picks = copyLineup(target, recent)
  assert.deepEqual(target, before)
  Object.assign(target, picks)
  assert.deepEqual(target, { ...before, formation: recent.formation, starting: [null, ...recent.starting.slice(1)] })
  assert.notDeepEqual(target.starting.slice(1), matchState(recent, duration(recent)).lineup.slice(1))
  assert.notEqual(target.formation, recent.formation)
  changePlayer(target, 1, target.available.at(-1)!, 0)
  assert.deepEqual(recent, original)
  assert.deepEqual(parseBackup(JSON.stringify(data)), data)
})

test('copy adapts to smaller and larger sides without importing match-only players or filling an absent keeper', () => {
  const squad = demoWorkspace().squads[0]
  const [target, source] = squad.games
  const guest = { id: newId(), name: 'Guest', number: 19, position: 'Goalkeeper' } as const
  addMatchPlayer(squad, source.id, guest, 'game')
  changePlayer(source, 0, guest.id, 0)
  resizeGame(target, { ...target.rules, size: 9 })
  const smaller = copyLineup(target, source)
  assert.deepEqual(smaller.formation, target.formation)
  assert.deepEqual(smaller.starting, [null, ...source.starting.slice(1, 4), ...source.starting.slice(7)])
  resizeGame(target, { ...target.rules, size: 15 })
  const larger = copyLineup(target, source)
  assert.equal(larger.starting.length, 15)
  assert.equal(larger.starting[0], null)
  assert.deepEqual(larger.starting.filter(Boolean), source.starting.slice(1))
  assert.ok(!target.available.includes(guest.id))
})

test('guests play in one game, survive restore and release their number after full time', () => {
  const data = demoWorkspace()
  const squad = data.squads[0]
  const [game, parallel] = squad.games
  const guest = { id: newId(), name: 'Guest', number: 19, position: 'Goalkeeper' } as const
  assert.ok(enableFixedNumbers(squad))
  setAvailable(game, [], squad)
  addMatchPlayer(squad, game.id, guest, 'game')
  assert.equal(nextNumber(usedNumbers(squad)), 20)
  assert.equal(nextNumber(usedNumbers(squad, parallel)), 19)
  game.starting = autoPick(game, squad)
  assert.equal(game.starting[0], guest.id)
  assert.ok(matchState(game, 0).played.has(guest.id))
  assert.match(teamSheet(squad, game), /19\. Guest/)
  assert.doesNotMatch(teamSheet(squad, parallel), /Guest/)
  const restore = () => parseBackup(JSON.stringify(data))
  parallel.available.push(guest.id)
  assert.throws(restore, /inconsistent/)
  parallel.available.pop()
  parallel.guests.push(guest)
  assert.throws(restore, /inconsistent/)
  parallel.guests.pop()
  game.guests[0] = { ...guest, number: squad.players[0].number }
  assert.throws(restore, /inconsistent/)
  game.guests[0] = guest
  start(game, 0, squad)
  finish(game, 45_000, squad)
  assert.equal(nextNumber(usedNumbers(squad)), 19)
  assert.throws(() => addMatchPlayer(squad, game.id, guest, 'squad'), /upcoming or live/)
  addMatchPlayer(squad, parallel.id, { ...guest, id: newId(), name: 'New player' }, 'squad')
  const restored = restore().squads[0]
  assert.deepEqual(restored.games[0].guests, [guest])
  assert.ok(!restored.players.some(p => p.id === guest.id))
  assert.equal(restored.players.at(-1)?.teamId, parallel.teamId)
  assert.equal(playerStats(restored.games, 0).get(guest.id)?.seconds, 45)
})

test('live additions join the bench without changing play or putting a squad-only player on other teams', () => {
  const data = demoWorkspace()
  const squad = data.squads[0]
  const [game, next] = squad.games
  const blue = { id: newId(), name: 'Blue', coachId: null }
  squad.teams.push(blue)
  const parallel = { ...structuredClone(next), id: newId(), teamId: blue.id }
  const otherLive = { ...structuredClone(next), id: newId() }
  squad.games.push(parallel, otherLive)
  start(otherLive, 0, squad)
  start(game, 0, squad)
  changePlayer(game, 2, game.available.at(-1)!, 10_000)
  const before = structuredClone(game)
  const extra = { id: newId(), name: 'Extra', number: null, position: 'Back' } as const
  const regular = { ...extra, name: 'Regular', id: newId() }
  addMatchPlayer(squad, game.id, extra, 'squad')
  addMatchPlayer(squad, game.id, regular, 'team')
  assert.deepEqual(game, { ...before, available: [...before.available, extra.id, regular.id],
    jerseyNumbers: { ...before.jerseyNumbers, [extra.id]: 17, [regular.id]: 18 } })
  assert.deepEqual(squad.players.slice(-2).map(p => p.teamId), [null, game.teamId])
  assert.ok(!next.available.includes(extra.id))
  assert.ok(next.available.includes(regular.id))
  for (const g of [parallel, otherLive]) assert.ok(!g.available.includes(extra.id) && !g.available.includes(regular.id))
  const restored = parseBackup(JSON.stringify(data)).squads[0]
  assert.deepEqual(restored.players, squad.players)
  assert.deepEqual(matchState(restored.games[0], 60), matchState(game, 60))
})

test('match numbers follow positions until throw-in and stay with players through substitutions and edits', () => {
  const data = demoWorkspace()
  const squad = data.squads[0]
  const [game, other] = squad.games
  const [keeper, back] = game.available
  const sub = game.available[13]
  changePlayer(game, 0, back, 0)
  assert.equal(matchPlayer(squad, game, back).number, 1)
  assert.equal(matchPlayer(squad, other, back).number, 2)
  assert.equal(matchPlayer(squad, game, sub).number, 14)
  start(game, 0, squad)
  changePlayer(game, 0, sub, 20_000)
  setAvailable(game, game.available.filter(id => id !== game.available[12]), squad)
  assert.equal(matchPlayer(squad, game, sub).number, 14)
  const guest = { id: newId(), name: 'Late', number: null, position: 'Back' } as const
  addMatchPlayer(squad, game.id, guest, 'game')
  assert.equal(matchPlayer(squad, game, guest.id).number, 13)
  assert.ok(enableFixedNumbers(squad))
  squad.players[0].number = 77
  assert.equal(matchPlayer(squad, other, keeper).number, 77)
  finish(game, 40_000, squad)
  const restored = parseBackup(JSON.stringify(data)).squads[0]
  assert.equal(matchPlayer(restored, restored.games[0], keeper).number, 2)
  assert.match(teamSheet(restored, restored.games[0]), /Goalkeeper — 1\. Rory Byrne/)
  game.jerseyNumbers![sub] = 1
  assert.throws(() => parseBackup(JSON.stringify(data)), /inconsistent/)
})

test('display formats keep compound surnames, accented initials and nicknames without changing the roster', () => {
  const squad = demoWorkspace().squads[0]
  const player = squad.players[0]
  player.name = 'Éabha Ní Riain'
  for (const [nameFormat, expected] of [
    ['First only', 'Éabha'], ['Surname only', 'Ní Riain'], ['First + surname', 'Éabha Ní Riain'],
    ['First + surname initial', 'Éabha N.'], ['First initial + surname', 'É. Ní Riain'],
  ] as const) {
    squad.nameFormat = nameFormat
    assert.equal(playerName(squad, player), expected)
    assert.equal(playerName(squad, { name: 'Jo' }), 'Jo')
    assert.ok(teamSheet(squad, squad.games[0]).includes(`Goalkeeper — 1. ${expected}\n`))
  }
  assert.equal(player.name, 'Éabha Ní Riain')
})

test('upgrading old saves keeps earlier shirts and assigned numbers with fixed numbering off by default', () => {
  const data = demoWorkspace()
  const squad = data.squads[0]
  assert.ok(enableFixedNumbers(squad))
  squad.players[0].number = 48
  const old = JSON.stringify(data, (key, value) =>
    ['fixedNumbers', 'nameFormat', 'jerseyNumbers', 'hoops', 'guests', 'customStats'].includes(key) ? undefined : value)
  const restored = parseBackup(old).squads[0]
  assert.equal(restored.fixedNumbers, false)
  const keeper = restored.players[0].id
  assert.equal(matchPlayer(restored, restored.games[0], keeper).number, 1)
  assert.equal(matchPlayer(restored, restored.games[2], keeper).number, 48)
  assert.ok(enableFixedNumbers(restored))
  assert.equal(matchPlayer(restored, restored.games[0], keeper).number, 48)
})

test('old backups keep plain jerseys and no guests; hoops must be distinct and in range', () => {
  const data = demoWorkspace()
  const old = JSON.stringify(data, (key, value) => ['hoops', 'guests'].includes(key) ? undefined : value)
  assert.deepEqual(parseBackup(old), data)
  const squad = data.squads[0]
  squad.hoops = { direction: 'Vertical', colour: 'White', count: 12 }
  const restore = () => parseBackup(JSON.stringify(data))
  assert.deepEqual(restore(), data)
  for (const count of [0, 1.5, 13]) {
    squad.hoops.count = count
    assert.throws(restore, /supported/)
  }
  squad.hoops = { direction: 'Horizontal', colour: squad.kit, count: 1 }
  assert.throws(restore, /supported/)
})

test('late confirmations, position swaps and undo credit only actual playing time', () => {
  const squad = demoWorkspace().squads[0]
  const game = squad.games[0]
  const change = game.plan[0]
  start(game, 1000, squad)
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
  const squad = demoWorkspace().squads[0]
  const game = squad.games[0]
  const first = game.plan[0]
  start(game, 0, squad)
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
  const squad = demoWorkspace().squads[0]
  const game = squad.games[0]
  game.rules = { ...game.rules, twoPointers: true, goalValue: 2 }
  const [playerId, bench] = [game.available[0], game.available.at(-1)!]
  start(game, 0, squad)
  for (const kind of ['goal', 'two', 'two', 'point', 'wide'] as const) {
    game.events.push({ type: 'stat', kind, id: newId(), at: 15, playerId, side: 'us' })
  }
  game.events.push({ type: 'stat', kind: 'goal', id: newId(), at: 25, playerId: null, side: 'them' })
  finish(game, 60_000, squad)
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

test('a corrected final score survives backup and can revert to the log without changing individual records', () => {
  const data = demoWorkspace()
  const game = data.squads[0].games[0]
  const scores = { us: emptyScore(), them: { ...emptyScore(), goal: 1 } }
  game.rules = { ...game.rules, twoPointers: true }
  start(game, 0, data.squads[0])
  assert.throws(() => correctResult(game, scores), /scored results/)
  const playerId = game.available[1]
  game.events.push({ type: 'stat', id: newId(), at: 10, side: 'us', playerId, kind: 'two' })
  finish(game, 120_000, data.squads[0])
  game.ratings[playerId] = 3
  const before = structuredClone(game)
  correctResult(game, scores)
  const restored = parseBackup(JSON.stringify(data)).squads[0].games[0]
  assert.equal(result(restored), 'Loss')
  assert.equal(restored.manualResult, null)
  assert.deepEqual(playerStats([restored], 0), playerStats([before], 0))
  correctResult(restored, { us: { ...emptyScore(), point: 2 }, them: emptyScore() })
  assert.equal(result(restored), 'Win')
  assert.deepEqual(restored, before)
  game.manualResult = scores
  assert.throws(() => parseBackup(JSON.stringify(data)), /inconsistent/)
})

test('custom stats enforce their values and association at event time, including when restored', () => {
  const data = demoWorkspace()
  const oldBackup = JSON.stringify(data, (key, value) => key === 'customStats' ? undefined : value)
  assert.deepEqual(parseBackup(oldBackup).squads[0].customStats, [])
  const squad = data.squads[0]
  const game = squad.games[0]
  game.rules = { ...game.rules, scoring: false }
  const block: CustomStat = { id: newId(), name: 'Block', perPlayer: true, archived: false, values: { type: 'count' } }
  const restart: CustomStat = { ...block, id: newId(), name: 'Restart', perPlayer: false,
    values: { type: 'choice', choices: ['Won', 'Lost'] } }
  const distance: CustomStat = { ...block, id: newId(), name: 'Distance', values: { type: 'number', min: 0, max: 30 } }
  squad.customStats.push(block, restart, distance)
  start(game, 0, squad)
  const starter = game.available[0]
  const reserve = game.available.at(-1)!
  const first: CustomEntry = { type: 'custom', id: newId(), at: 0, statId: block.id, playerId: starter, value: 1 }
  const team: CustomEntry = { ...first, id: newId(), statId: restart.id, playerId: null, value: 'Won' }
  const last: CustomEntry = { ...first, id: newId(), statId: distance.id, playerId: reserve, at: 15, value: 30 }
  game.events.push(first, team)
  changePlayer(game, 0, reserve, 10_000)
  game.events.push(last, { ...last, id: newId(), value: 0 })
  finish(game, 30_000, squad)
  block.archived = true
  const restore = () => parseBackup(JSON.stringify(data)).squads[0].games[0]
  const restored = restore()
  const totals = customTotals([restored])
  assert.equal(totals.get(restart.id)?.choices.get('Won'), 1)
  assert.equal(totals.get(distance.id)?.count, 2)
  assert.equal(customTotals([restored], reserve).get(distance.id)?.sum, 30)
  assert.deepEqual([...customTotals([restored], starter).keys()], [block.id])
  assert.deepEqual(scoreboard(restored), { us: emptyScore(), them: emptyScore() })
  assert.doesNotMatch(teamSheet(squad, game), /Block|Restart|Distance|Won/)
  for (const [entry, change] of [
    [first, { playerId: null }], [first, { value: 2 }], [first, { statId: newId() }],
    [team, { playerId: starter }], [team, { value: 'Unknown' }],
    [last, { playerId: starter }], [last, { value: 31 }], [last, { value: '30' }],
  ] as const) {
    const valid = { ...entry }
    Object.assign(entry, change)
    assert.throws(restore, /inconsistent/)
    Object.assign(entry, valid)
  }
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
  setAvailable(game, game.available.slice(1), data.squads[0])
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
