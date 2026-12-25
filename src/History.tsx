import { useState } from 'react'
import { CalendarDays, ChartColumn, ChevronRight, Clock3, LockKeyhole, MapPin, Pencil, Plus } from 'lucide-react'
import { CustomStats, CustomSummary } from './CustomStats.tsx'
import { elapsed, fixtures, points, result, results, scoreboard, scoreText, timeText, total } from './match.ts'
import { playerName, rosterLabel, teamName } from './model.ts'
import type { Edit, Game, Squad } from './model.ts'
import { average, playerStats } from './stats.ts'
import { Crest, dateLabel, Empty, Jersey } from './ui.tsx'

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

export function Games({ squad, now, open, create, resultsTab, navigate, editDetails }: HistoryProps & {
  create: () => void; resultsTab: boolean; navigate: (page: 'Games' | 'Results') => void; editDetails: (game: Game) => void
}) {
  const [team, choose] = useState('')
  const games = squad.games.filter(g => !team || g.teamId === team)
  const upcoming = fixtures(games)
  const completed = results(games)
  const shown = resultsTab ? completed : upcoming
  return <>
    <div className="split page-heading">
      <div><h1>Games</h1><p>{squad.name}</p></div>
      <button className="btn primary" onClick={create}><Plus />New game</button>
    </div>
    <div className="tabs">
      <button aria-pressed={!resultsTab} onClick={() => navigate('Games')}>Fixtures <span className="count">{upcoming.length}</span></button>
      <button aria-pressed={resultsTab} onClick={() => navigate('Results')}>Results <span className="count">{completed.length}</span></button>
      <TeamFilter squad={squad} value={team} set={choose} />
    </div>
    <div className="card">
      {shown.map(game => <div key={game.id} className="action-row fixture-row">
        <Fixture game={game} now={now} squad={squad} open={() => open(game)} />
        <button className="btn small" aria-label={`Edit game vs ${game.opponent}, ${teamName(squad, game.teamId)}`}
          onClick={() => editDetails(game)}><Pencil />Edit</button>
      </div>)}
      {!shown.length && <Empty icon={<CalendarDays />} title={resultsTab ? 'No results yet' : 'No fixtures yet'}>
        <p>{!resultsTab ? 'Create a game to pick your team and plan changes.' :
          'Finish a game or enter a result from a fixture’s menu.'}</p>
      </Empty>}
    </div>
  </>
}

type StatsView = 'Stats' | 'Player stats' | 'Custom stats'
type StatsProps = HistoryProps & {
  playerId: string; showPlayer: (id: string) => void; edit: Edit<Squad>
  view: StatsView; navigate: (page: StatsView | 'Squad') => void
}

export function Stats(props: StatsProps) {
  const { squad, edit, view, navigate } = props
  const [team, choose] = useState('')
  const [sport, filter] = useState('')
  const all = results(squad.games)
  const games = all.filter(g => (!team || g.teamId === team) && (!sport || g.sport === sport))
  const sports = [...new Set(all.map(g => g.sport))]
  return <>
    <div className="split page-heading">
      <div><h1>{view}</h1><p>{squad.name}{view !== 'Custom stats' && ' · Completed games'}</p></div>
      {view !== 'Custom stats' && <div className="row">
        <TeamFilter squad={squad} value={team} set={choose} />
        {sports.length > 1 && <select aria-label="Filter by sport" value={sport} onChange={e => filter(e.target.value)}>
          <option value="">All sports</option>
          {sports.map(s => <option key={s}>{s}</option>)}
        </select>}
      </div>}
    </div>
    <div className="tabs">
      {(['Stats', 'Player stats', 'Custom stats'] as const).map(tab =>
        <button key={tab} aria-pressed={view === tab} onClick={() => navigate(tab)}>{tab === 'Stats' ? 'Team stats' : tab}</button>)}
    </div>
    {view === 'Custom stats' ? <CustomStats squad={squad} edit={edit} /> : view === 'Player stats' ?
      <PlayerReport {...props} games={games} /> : <TeamReport {...props} games={games} />}
  </>
}

function TeamReport({ squad, now, games, open, showPlayer }: StatsProps & { games: Game[] }) {
  const [order, sort] = useState('Time played')
  const names = new Map(squad.players.map(p => [p.id, playerName(squad, p)]))
  const rows = [...playerStats(games, now)].filter(([id]) => names.has(id))
  const name = (id: string) => names.get(id)!
  rows.sort(([aid, a], [bid, b]) => {
    if (order === 'Rating') return (average(b.ratings) ?? 0) - (average(a.ratings) ?? 0)
    if (order === 'Name') return name(aid).localeCompare(name(bid))
    return b.seconds - a.seconds
  })
  const outcomes = games.map(result)
  return <>
    {!games.length ? <div className="card"><Empty title="No match stats yet" icon={<ChartColumn />}>
      <p>Completed games will show up here.</p>
    </Empty></div> : <>
      <div className="numbers">
        {['Played', 'Win', 'Draw', 'Loss'].map((label, i) => <div key={label} className="card">
          <small>{['Played', 'Wins', 'Draws', 'Losses'][i]}</small>
          <strong>{i ? outcomes.filter(r => r === label).length : games.length}</strong>
        </div>)}
      </div>
      <div className="card stats">
        <div className="card-title"><h2>Player stats</h2>
          <select aria-label="Sort players by" value={order} onChange={e => sort(e.target.value)}>
            <option>Time played</option><option>Name</option><option>Rating</option>
          </select>
        </div>
        {!rows.length && <p className="hint">No squad players in these games. Guests stay in the match record.</p>}
        {!!rows.length && <small className="swipe-hint">Scroll across for scores and ratings.</small>}
        <div className="table-scroll">
          <table>
            <thead><tr><th>Player</th><th>Games</th><th>Starts</th><th>Time (m:s)</th><th>Goals</th><th>Points</th>
              <th>Wides</th><th>Saves</th><th>Tackles</th><th>Avg. rating</th></tr></thead>
            <tbody>{rows.map(([id, row]) => <tr key={id}>
              <th><button className="link" onClick={() => showPlayer(id)}>{name(id)}<ChevronRight /></button></th>
              <td>{row.appearances}</td><td>{row.starts}</td><td>{timeText(row.seconds)}</td>
              <td>{row.goal}</td><td>{points(row)}</td><td>{row.wide}</td><td>{row.save}</td><td>{row.tackle}</td>
              <td>{average(row.ratings)?.toFixed(1) ?? '–'}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <p className="hint"><LockKeyhole />Ratings are private, from 1 to 3. Unrated games are excluded from the average.
          Time and individual scores come from live tracking only.</p>
      </div>
      <CustomSummary games={games} squad={squad} />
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

function PlayerReport({ squad, games, now, open, playerId, showPlayer, navigate }: StatsProps & { games: Game[] }) {
  const players = [...squad.players].sort((a, b) => Number(a.archived) - Number(b.archived)
    || (squad.fixedNumbers ? (a.number ?? 0) - (b.number ?? 0) : 0))
  const player = players.find(p => p.id === playerId) ?? players[0]
  if (!player) return <div className="card"><Empty title="No players yet" icon={<ChartColumn />}>
    <button className="btn primary" onClick={() => navigate('Squad')}>Add players</button>
  </Empty></div>
  const history = games.filter(g => g.available.includes(player.id))
  const stats = playerStats(history, now).get(player.id)
  const tracked = history.some(g => !g.manualResult)
  const scored = history.some(g => !g.manualResult && g.rules.scoring)
  return <div className="stack player-report">
    <div className="card pad split player-profile">
      <div className="row">
        <Jersey design={squad} number={squad.fixedNumbers ? player.number : null} />
        <div>
          <select aria-label="Player" value={player.id} onChange={e => showPlayer(e.target.value)}>
            {players.map(p => <option key={p.id} value={p.id}>{rosterLabel(squad, p)}{p.archived && ' (archived)'}</option>)}
          </select>
          <p>{player.position}{squad.teams.length > 1 && ` · ${teamName(squad, player.teamId)}`}</p>
        </div>
      </div>
      {stats && <div className="player-totals">
        <div><small>Goals</small><strong>{scored ? stats.goal : '–'}</strong></div>
        <div><small>Points</small><strong>{scored ? points(stats) : '–'}</strong></div>
        <div><small>Wides</small><strong>{scored ? stats.wide : '–'}</strong></div>
        <div><small>Saves</small><strong>{tracked ? stats.save : '–'}</strong></div>
        <div><small>Tackles</small><strong>{tracked ? stats.tackle : '–'}</strong></div>
      </div>}
    </div>
    {!stats ? <div className="card"><Empty icon={<ChartColumn />} title="No match stats yet">
      <p>{playerName(squad, player)} hasn’t been selected for a completed game with these filters.</p>
    </Empty></div> : <>
      <div className="numbers">
        <div className="card"><small>Appearances</small><strong>{stats.appearances}</strong></div>
        <div className="card"><small>Starts</small><strong>{stats.starts}</strong></div>
        <div className="card"><small>Time (m:s)</small><strong>{tracked ? timeText(stats.seconds) : '–'}</strong></div>
        <div className="card"><small>Avg. rating</small><strong>{average(stats.ratings)?.toFixed(1) ?? '–'}</strong></div>
      </div>
      <CustomSummary games={history} squad={squad} playerId={player.id} />
      <div className="card stats">
        <div className="card-title"><h2>Game by game</h2><span className="pill"><LockKeyhole />Private</span></div>
        <small className="swipe-hint">Scroll across for scores and ratings.</small>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Opponent</th><th>Role</th><th>Time (m:s)</th><th>Goals</th><th>Points</th>
              <th>Wides</th><th>Saves</th><th>Tackles</th><th>Rating</th></tr></thead>
            <tbody>{history.map(game => {
              const row = playerStats([game], now).get(player.id)!
              const played = !game.manualResult && row.appearances > 0
              const scoring = played && game.rules.scoring
              return <tr key={game.id}>
                <th>
                  <button className="link" onClick={() => open(game)}>{game.opponent}<ChevronRight /></button>
                  <small>{dateLabel(game.date, true)} · {game.sport}
                    {squad.teams.length > 1 && ` · ${teamName(squad, game.teamId)}`}</small>
                </th>
                <td>{row.starts ? 'Started' : game.manualResult ? '–' : played ? 'Sub' : 'Did not play'}</td>
                <td>{game.manualResult ? 'Not tracked' : played ? timeText(row.seconds) : '–'}</td>
                <td>{scoring ? row.goal : '–'}</td><td>{scoring ? points(row) : '–'}</td><td>{scoring ? row.wide : '–'}</td>
                <td>{played ? row.save : '–'}</td><td>{played ? row.tackle : '–'}</td><td>{game.ratings[player.id] ?? '–'}</td>
              </tr>
            })}</tbody>
          </table>
        </div>
        <p className="hint"><LockKeyhole />Private ratings are from 1 to 3. Unrated games don’t affect the average.
          Only live tracking contributes time and individual scores. Points include two-pointers.</p>
      </div>
    </>}
  </div>
}
