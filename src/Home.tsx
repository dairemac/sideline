import { ArrowRight, CalendarDays, ChartColumn, ChevronRight, Clock3, MapPin, Plus, UserRound, Users } from 'lucide-react'
import { FieldLines } from './Lineup.tsx'
import { elapsed, fixtures, matchState, result, results, scoreboard, scoreText, timeText } from './match.ts'
import { localDate, matchPlayer, teamName } from './model.ts'
import type { Game, Squad } from './model.ts'
import { playingArea, slots } from './sports.ts'
import { Crest, dateLabel, Jersey } from './ui.tsx'

type HomeProps = {
  squad: Squad
  now: number
  open: (game: Game) => void
  create: () => void
  newSquad: () => void
  navigate: (page: 'Games' | 'Results' | 'Squad' | 'Stats' | 'Player stats') => void
}

function FeaturedGame({ game, squad, now, open }: Pick<HomeProps, 'squad' | 'now' | 'open'> & { game: Game }) {
  const live = game.status === 'live'
  const at = elapsed(game, now)
  const { lineup } = matchState(game, at)
  const { us, them } = scoreboard(game)
  const picked = lineup.filter(Boolean).length
  const due = live && game.plan.some(p => p.at <= at)
  return <section className="feature">
    <div className="feature-info">
      <div className="row feature-tag">
        <strong>{live ? `Live · ${timeText(at)}` : 'Next game'}</strong>
        <span>{game.sport !== squad.sport && `${game.sport} · `}{game.competition} · {game.rules.size}-a-side</span>
      </div>
      <h2>{teamName(squad, game.teamId)} <em>vs</em> {game.opponent}</h2>
      <div className="row feature-meta">
        {live && game.rules.scoring ? <strong>{scoreText(us, game)} : {scoreText(them, game)}</strong> :
          <span><CalendarDays />{dateLabel(game.date)} · {game.date.slice(11)}</span>}
        {game.venue && <span><MapPin />{game.venue}</span>}
      </div>
      <div className="row feature-action">
        <button className="btn" onClick={() => open(game)}>{live ? 'Open tracker' : 'Open line-up'}<ArrowRight /></button>
        <span>{due ? 'Substitution due' : `${picked}/${game.rules.size} ${live ? `on ${playingArea(game.sport)}` : 'picked'}`}</span>
      </div>
    </div>
    <button className="preview-pitch pitch" data-sport={game.sport}
      aria-label={live ? 'View live game' : `View team on ${playingArea(game.sport)}`} onClick={() => open(game)}>
      <FieldLines sport={game.sport} />
      {slots(game.formation, game.sport).map(({ x, y, position }, i) => {
        const id = lineup[i]
        return <span key={i} style={{ left: `${100 - y}%`, top: `${x}%` }}>
          {id ? <Jersey design={squad} keeper={position === 'Goalkeeper'} number={matchPlayer(squad, game, id).number} /> : <Plus />}
        </span>
      })}
    </button>
  </section>
}

function MatchList({ squad, now, games, open, more, title }: Pick<HomeProps, 'squad' | 'now' | 'open'> & {
  games: Game[]; more: () => void; title: string
}) {
  return <section className="card home-list">
    <div className="card-title">
      <h2>{title}</h2>
      <button className="link" aria-label={`All ${title.toLowerCase()}`} onClick={more}>View all <ArrowRight /></button>
    </div>
    {!games.length && <p>No {title.toLowerCase()} yet.</p>}
    {games.map(g => {
      const date = new Date(g.date)
      const { us, them } = scoreboard(g)
      const outcome = result(g)
      const live = g.status === 'live'
      const at = elapsed(g, now)
      return <button className="home-game" key={g.id} onClick={() => open(g)}>
        <span className="date-block">
          <b>{date.getDate()}</b>{date.toLocaleDateString('en-IE', { month: 'short' })}
        </span>
        <span className="opponent">
          <strong>{squad.teams.length > 1 && `${teamName(squad, g.teamId)} `}<em>vs</em> {g.opponent}</strong>
          <small>{g.competition} · {g.sport}</small>
        </span>
        {live ? <span className="pill live"><Clock3 />{g.plan.some(p => p.at <= at) ? 'Sub due' : timeText(at)}</span> :
          g.status === 'upcoming' ? <strong>{g.date.slice(11)}</strong> :
          <span className="home-result">
            {g.rules.scoring && <b>{scoreText(us, g)} : {scoreText(them, g)}</b>}
            <span className={`pill ${outcome?.toLowerCase() ?? ''}`}>{outcome ?? 'Played'}</span>
          </span>}
        <ChevronRight />
      </button>
    })}
  </section>
}

export function Home(props: HomeProps) {
  const { squad, now, navigate, create, newSquad } = props
  const players = squad.players.filter(p => !p.archived).length
  const today = localDate(new Date(now)).slice(0, 10)
  const schedule = fixtures(squad.games)
  const current = schedule.filter(g => g.status === 'live')
  const next = current.find(g => g.id === squad.gameId) ?? current[0] ?? schedule.find(g => g.date >= today)
  const recent = results(squad.games)
  const remaining = schedule.filter(g => g.id !== next?.id && (g.status === 'live' || g.date >= today))
  return <section aria-label="Home">
    <div className="split page-heading home-heading">
      <div className="row">
        <Crest kit={squad.kit} />
        <div><h1>Home</h1><p>{squad.name} · {squad.sport}{squad.teams.length > 1 && ` · ${squad.teams.length} teams`}</p></div>
      </div>
      <div className="row">
        {squad.demo && <button className="btn" onClick={newSquad}>Create your squad</button>}
        <button className="btn primary" onClick={create}><Plus />New game</button>
      </div>
    </div>
    <div className="home-top">
      {next ? <FeaturedGame {...props} game={next} /> : <section className="feature">
        <div className="feature-info">
          <div className="feature-tag"><strong>Matchday</strong></div>
          <h2>No upcoming games</h2>
          <p>{players ? 'Choose a date and opponent to start your next line-up.' : 'Add your players to start picking teams.'}</p>
          <div className="feature-action">
            <button className="btn" onClick={players ? create : () => navigate('Squad')}>
              {players ? 'Plan a game' : 'Add players'}<ArrowRight />
            </button>
          </div>
        </div>
      </section>}
      <section className="card shortcuts" aria-label="Squad shortcuts">
        <button onClick={() => navigate('Squad')}><span className="symbol"><Users /></span>
          <span>Manage squad<small>{players} {players === 1 ? 'player' : 'players'} · {squad.coaches.length} {squad.coaches.length === 1 ? 'coach' : 'coaches'}</small></span>
          <ChevronRight />
        </button>
        <button onClick={() => navigate('Player stats')}><span className="symbol"><UserRound /></span>
          <span>Player stats<small>Playing time, scores and ratings</small></span><ChevronRight />
        </button>
        <button onClick={() => navigate('Stats')}><span className="symbol"><ChartColumn /></span>
          <span>Team stats<small>{recent.length} completed {recent.length === 1 ? 'game' : 'games'}</small></span><ChevronRight />
        </button>
      </section>
    </div>
    <div className="home-bottom">
      <MatchList {...props} games={remaining.filter((g, i) => g.status === 'live' || i < 3)} title="More fixtures" more={() => navigate('Games')} />
      <MatchList {...props} games={recent.slice(0, 3)} title="Recent results" more={() => navigate('Results')} />
    </div>
  </section>
}
