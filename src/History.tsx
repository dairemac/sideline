import { useState } from 'react'
import { CalendarDays, ChartColumn, ChevronRight, Clock3, LockKeyhole, MapPin, Plus } from 'lucide-react'
import { elapsed, points, result, scoreboard, scoreText, timeText, total } from './match.ts'
import { playerById, teamName } from './model.ts'
import type { Game, Squad } from './model.ts'
import { average, playerStats } from './stats.ts'
import { Crest, dateLabel, Empty } from './ui.tsx'

function TeamFilter({ squad, value, set }: { squad: Squad; value: string; set: (value: string) => void }) {
  return squad.teams.length > 1 && <select aria-label="Filter by team" value={value} onChange={e => set(e.target.value)}>
    <option value="">All teams</option>
    {squad.teams.map(t => <option value={t.id} key={t.id}>{t.name}</option>)}
  </select>
}

function Fixture({ game, squad, now, open }: { game: Game; squad: Squad; now: number; open: () => void }) {
  const { us, them } = scoreboard(game)
  const outcome = result(game)
  return <button className="fixture" onClick={open}>
    <div className="fixture-date">
      <strong>{dateLabel(game.date, new Date(game.date).getFullYear() !== new Date(now).getFullYear())}</strong>
      <small>{game.date.slice(11)}</small>
    </div>
    <div className="row">
      <Crest kit={squad.kit} />
      <div>
        <h3>{teamName(squad, game.teamId)} <em>vs</em> {game.opponent}</h3>
        <small>{game.sport} · {game.competition} · {game.rules.size}-a-side</small>
        {game.venue && <small className="row"><MapPin />{game.venue}</small>}
      </div>
    </div>
    <div className="fixture-state">
      {game.status === 'live' && <span className="pill live"><Clock3 />Live {timeText(elapsed(game, now))}</span>}
      {game.status === 'upcoming' && <small>{game.starting.filter(Boolean).length}/{game.rules.size} picked</small>}
      {game.status !== 'upcoming' && game.rules.scoring && <strong>{scoreText(us)} : {scoreText(them)}</strong>}
      {game.status === 'finished' && <span className={`pill ${outcome?.toLowerCase() ?? ''}`}>{outcome ?? 'Played'}</span>}
    </div>
    <ChevronRight />
  </button>
}

type HistoryProps = { squad: Squad; now: number; open: (game: Game) => void }

export function Games({ squad, now, open, create }: HistoryProps & { create: () => void }) {
  const [tab, select] = useState('Fixtures')
  const [team, choose] = useState('')
  const games = squad.games.filter(g => !team || g.teamId === team)
  const fixtures = games.filter(g => g.status !== 'finished').sort((a, b) =>
    Number(b.status === 'live') - Number(a.status === 'live') || a.date.localeCompare(b.date))
  const results = games.filter(g => g.status === 'finished').sort((a, b) => b.date.localeCompare(a.date))
  const shown = tab === 'Fixtures' ? fixtures : results
  return <>
    <div className="split page-heading">
      <div><h1>Games</h1><p>{squad.name}</p></div>
      <button className="btn primary" onClick={create}><Plus />New game</button>
    </div>
    <div className="tabs">
      {['Fixtures', 'Results'].map((name, i) => <button key={name} aria-pressed={tab === name}
        onClick={() => select(name)}>{name} <span className="count">{i ? results.length : fixtures.length}</span></button>)}
      <TeamFilter squad={squad} value={team} set={choose} />
    </div>
    <div className="card">
      {shown.map(game => <Fixture key={game.id} game={game} now={now} squad={squad} open={() => open(game)} />)}
      {!shown.length && <Empty icon={<CalendarDays />} title={`No ${tab.toLowerCase()} yet`}>
        <p>{tab === 'Fixtures' ? 'Create a game to pick your team and plan changes.' :
          'Finish a game or enter a result from a fixture’s menu.'}</p>
      </Empty>}
    </div>
  </>
}

export function Stats({ squad, now, open }: HistoryProps) {
  const [team, choose] = useState('')
  const [sport, filter] = useState('')
  const [order, sort] = useState('Time played')
  const all = squad.games.filter(g => g.status === 'finished')
  const games = all.filter(g => (!team || g.teamId === team) && (!sport || g.sport === sport))
    .sort((a, b) => b.date.localeCompare(a.date))
  const rows = [...playerStats(games, now)]
  const name = (id: string) => playerById(squad, id).name
  rows.sort(([aid, a], [bid, b]) => {
    if (order === 'Rating') return (average(b.ratings) ?? 0) - (average(a.ratings) ?? 0)
    if (order === 'Name') return name(aid).localeCompare(name(bid))
    return b.seconds - a.seconds
  })
  const sports = [...new Set(all.map(g => g.sport))]
  const results = games.map(result)
  return <>
    <div className="split page-heading">
      <div><h1>Stats</h1><p>{squad.name} · Completed games</p></div>
      <div className="row">
        <TeamFilter squad={squad} value={team} set={choose} />
        {sports.length > 1 && <select aria-label="Filter by sport" value={sport} onChange={e => filter(e.target.value)}>
          <option value="">All sports</option>
          {sports.map(s => <option key={s}>{s}</option>)}
        </select>}
      </div>
    </div>
    {!games.length ? <div className="card"><Empty title="No match stats yet" icon={<ChartColumn />}>
      <p>Completed games will show up here.</p>
    </Empty></div> : <>
      <div className="numbers">
        {['Played', 'Win', 'Draw', 'Loss'].map((label, i) => <div key={label} className="card">
          <small>{['Played', 'Wins', 'Draws', 'Losses'][i]}</small>
          <strong>{i ? results.filter(r => r === label).length : games.length}</strong>
        </div>)}
      </div>
      <div className="card stats">
        <div className="card-title"><h2>Player stats</h2>
          <select aria-label="Sort players by" value={order} onChange={e => sort(e.target.value)}>
            <option>Time played</option><option>Name</option><option>Rating</option>
          </select>
        </div>
        <small className="swipe-hint">Scroll across for scores and ratings.</small>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Player</th><th>Games</th><th>Starts</th><th>Time (m:s)</th><th>Goals</th><th>Points</th>
              <th>Wides</th><th>Saves</th><th>Tackles</th><th>Avg. rating</th></tr></thead>
            <tbody>{rows.map(([id, row]) => <tr key={id}>
              <th>{name(id)}</th><td>{row.appearances}</td><td>{row.starts}</td><td>{timeText(row.seconds)}</td>
              <td>{row.goal}</td><td>{points(row)}</td><td>{row.wide}</td><td>{row.save}</td><td>{row.tackle}</td>
              <td>{average(row.ratings)?.toFixed(1) ?? '–'}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <p className="hint"><LockKeyhole />Ratings are private, from 1 to 3. Unrated games are excluded from the average.
          Time and individual scores come from live tracking only.</p>
      </div>
      <div className="card results">
        <div className="card-title"><h2>Results</h2></div>
        {games.map(game => {
          const { us, them } = scoreboard(game)
          return <button className="split list-row" key={game.id} onClick={() => open(game)}>
            <span>{dateLabel(game.date)}</span><strong>{teamName(squad, game.teamId)} vs {game.opponent}</strong>
            {game.rules.scoring && <b>{total(us, game.rules)} : {total(them, game.rules)}</b>}
            <ChevronRight />
          </button>
        })}
      </div>
    </>}
  </>
}
