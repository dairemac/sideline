import { useState } from 'react'
import {
  ArrowLeftRight, Check, FastForward, LockKeyhole, MessageSquarePlus, Pause,
  Pencil, Play, Radio, Timer, Undo2, UserRoundPlus,
} from 'lucide-react'
import { CustomSummary } from './CustomStats.tsx'
import {
  duration, elapsed, matchState, move, pause, periodEnd, result,
  scoreboard, scoreText, setClock, start, timeText, total, undo,
} from './match.ts'
import { matchPlayer, newId, teamName } from './model.ts'
import type { CustomEntry, CustomStat, Game, Kind, MatchEvent, Rating, Squad } from './model.ts'
import { ChangeEditor, ChangeList } from './Plan.tsx'
import { gameStart, playingArea, sportFamily, statLabel, statNames, statPoints, statTypes } from './sports.ts'
import { customTotals, reportKinds, teamStats, timeKnown, validEntry } from './stats.ts'
import { Actions, Empty, Jersey, Modal, TimeFields } from './ui.tsx'
import type { MatchProps } from './ui.tsx'

function ScoreDisplay({ game, squad }: Pick<MatchProps, 'game' | 'squad'>) {
  const scores = scoreboard(game)
  const outcome = result(game)
  return <div className="scoreboard">
    {(['us', 'them'] as const).map(side => <div key={side}>
      <span>{side === 'us' ? teamName(squad, game.teamId) : game.opponent}</span>
      {game.rules.scoring && <strong>{scoreText(scores[side], game)}
        {sportFamily(game.sport) === 'Gaelic' && <small> ({total(scores[side], game)})</small>}</strong>}
    </div>)}
    <b>{outcome ?? 'vs'}</b>
  </div>
}

function EditTime({ game, at, edit, close }: MatchProps & { close: () => void }) {
  const [time, set] = useState(at)
  const min = game.events.at(-1)?.at ?? 0
  const max = duration(game)
  const valid = time >= min && time <= max
  return <Modal title="Adjust match clock" close={close}>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      edit(g => setClock(g, time))
      close()
    }}>
      <p>Enter total playing time without breaks. Saving will pause the clock.</p>
      <TimeFields value={time} set={set} max={max} />
      {!valid && <p role="alert">Choose a time between the last event ({timeText(min)}) and full time ({timeText(max)}).</p>}
      <Actions close={close} label="Set time" disabled={!valid} />
    </form>
  </Modal>
}

export function ClockControl({ game, edit, at, squad }: MatchProps) {
  const end = at >= periodEnd(game)
  const running = game.clock.since !== null && !end
  if (at >= duration(game)) return <span className="pill">Full time</span>
  return <button className="btn primary" onClick={() => edit(g => running ? pause(g, Date.now()) : start(g, Date.now(), squad))}>
    {running ? <><Pause />Pause</> : end ? <><FastForward />Next period</> : <><Play />Resume</>}
  </button>
}

function logText(squad: Squad, game: Game, event: MatchEvent, lineup: Game['starting']) {
  const name = (id: string) => matchPlayer(squad, game, id).name
  switch (event.type) {
    case 'note': return event.text
    case 'stat': return `${statNames[event.kind]} · ${event.playerId ? name(event.playerId) : event.side === 'us' ? 'Our team' : 'Opposition'}`
    case 'custom': {
      const stat = squad.customStats.find(s => s.id === event.statId)!
      return `${stat.name}${stat.values.type === 'count' ? '' : `: ${event.value}`} · ${event.playerId ? name(event.playerId) : 'Our team'}`
    }
    case 'change': {
      const { off, on } = event
      if (on && off && lineup.includes(on)) return `Position swap · ${name(off)} & ${name(on)}`
      if (on && off) return `${name(on)} on · ${name(off)} off`
      return on ? `${name(on)} on` : `${name(off!)} off`
    }
  }
}

function EventLog({ game, squad, edit }: MatchProps) {
  const lineup = [...game.starting]
  const events = game.events.map(event => {
    const text = logText(squad, game, event, lineup)
    if (event.type === 'change') move(lineup, event.slot, event.on)
    return { ...event, text }
  })
  return <section className="card log">
    <div className="card-title">
      <h2>Match log <span className="count">{events.length}</span></h2>
      {events.length > 0 && game.status === 'live' &&
        <button className="link" onClick={() => edit(undo)}><Undo2 />Undo last</button>}
    </div>
    {!events.length ? <p>Scores, substitutions and notes will appear here.</p> :
      <div className="log-entries">
        {events.reverse().map(e => <div className="log-entry" key={e.id}>
          <span className="clock">{timeText(e.at)}</span>
          <span>{e.text}</span>
        </div>)}
      </div>}
  </section>
}

function PlayerButtons({ squad, game, lineup, pick }: {
  squad: Squad; game: Game; lineup: Game['starting']; pick: (id: string) => void
}) {
  return <div className="player-grid">{lineup.filter(id => id !== null).map(id => {
    const p = matchPlayer(squad, game, id)
    return <button className="btn" key={id} onClick={() => pick(id)}><b>{p.number}</b> {p.name}</button>
  })}</div>
}

function Scoring({ game, edit, at, squad }: MatchProps) {
  const [pending, set] = useState<{ kind: Kind; time: number } | null>(null)
  const { lineup } = matchState(game, at)
  function record(side: 'us' | 'them', kind: Kind, time: number, playerId: string | null) {
    edit(g => g.events.push({ id: newId(), type: 'stat', at: time, side, kind, playerId }))
    set(null)
  }
  return <>
    <section className="card pad scoring">
      <h2>Record an event</h2>
      {(['us', 'them'] as const).map(side => <div key={side}>
        <h3>{side === 'us' ? teamName(squad, game.teamId) : game.opponent}</h3>
        <div className={`event-buttons${sportFamily(game.sport) === 'Gaelic' ? '' : ' sport-events'}`}>{statTypes(game).map(kind =>
          <button key={kind} className={`btn${kind === 'goal' || statPoints[kind] ? ' scoring-event' : ''}`}
            aria-label={`${side === 'us' ? 'Our' : 'Opposition'} ${statNames[kind]}`}
            onClick={() => {
              const time = elapsed(game, Date.now())
              if (side === 'us' && lineup.some(Boolean)) set({ kind, time })
              else record(side, kind, time, null)
            }}>{kind === 'two' && sportFamily(game.sport) === 'Gaelic' ? '2 pts' : statNames[kind]}
            {statPoints[kind] && sportFamily(game.sport) !== 'Gaelic' && <b>+{statPoints[kind]}</b>}</button>)}</div>
      </div>)}
      {game.rules.scoring && sportFamily(game.sport) === 'Gaelic' &&
        <p className="hint">A goal is worth {game.rules.goalValue} {game.rules.goalValue === 1 ? 'point' : 'points'}. Totals are in brackets.</p>}
    </section>
    {pending && <Modal title={`${statNames[pending.kind]} at ${timeText(pending.time)}`} close={() => set(null)}>
      <div className="stack">
        <button className="btn primary" onClick={() => record('us', pending.kind, pending.time, null)}>Record without a player</button>
        <PlayerButtons squad={squad} game={game} lineup={lineup} pick={id => record('us', pending.kind, pending.time, id)} />
      </div>
    </Modal>}
  </>
}

type PendingStat = { stat: CustomStat; at: number; playerId: string | null }

function CustomTracking({ game, squad, edit, lineup }: MatchProps & { lineup: Game['starting'] }) {
  const [pending, set] = useState<PendingStat | null>(null)
  const [error, fail] = useState('')
  const active = squad.customStats.filter(stat => !stat.archived)
  const totals = customTotals([game])
  const close = () => { set(null); fail('') }
  function record({ stat, at, playerId }: PendingStat, value: CustomEntry['value']) {
    const entry: CustomEntry = { type: 'custom', id: newId(), statId: stat.id, at, playerId, value }
    if (!validEntry(stat, entry, lineup)) return fail('Check the selected player and value.')
    edit(g => g.events.push(entry))
    close()
  }
  function choose(next: PendingStat) {
    if (next.stat.values.type === 'count' && (!next.stat.perPlayer || next.playerId)) record(next, 1)
    else set(next)
  }
  return <section className="card pad stack">
    <div className="split">
      <h2>Custom stats</h2>
      <a className="link" href="#custom-stats">{active.length ? 'Manage stats' : 'Set up stats'}</a>
    </div>
    {!!active.length && <div className="custom-buttons">
      {active.map(stat => <button key={stat.id} className="btn" aria-label={`Record ${stat.name}`}
        disabled={stat.perPlayer && !lineup.some(Boolean)}
        onClick={() => choose({ stat, at: elapsed(game, Date.now()), playerId: null })}>
        <span>{stat.name}<small>{stat.perPlayer ? 'Player' : 'Team only'}</small></span>
        <span className="count">{totals.get(stat.id)?.count ?? 0}</span>
      </button>)}
    </div>}
    {!lineup.some(Boolean) && active.some(stat => stat.perPlayer) && <p>Put players on the {playingArea(game.sport)} to record player stats.</p>}
    {pending && <Modal title={`${pending.stat.name} at ${timeText(pending.at)}`} close={close}>
      <div className="stack">
        {pending.stat.perPlayer && !pending.playerId ?
          <PlayerButtons squad={squad} game={game} lineup={lineup} pick={id => choose({ ...pending, playerId: id })} /> : <>
            {pending.playerId && <button className="link" onClick={() => set({ ...pending, playerId: null })}>
              {matchPlayer(squad, game, pending.playerId).name} <Pencil />
            </button>}
            {pending.stat.values.type === 'choice' && <div className="player-grid">
              {pending.stat.values.choices.map(value => <button key={value} className="btn"
                onClick={() => record(pending, value)}>{value}</button>)}
            </div>}
            {pending.stat.values.type === 'number' && <form className="stack" onSubmit={e => {
              e.preventDefault()
              record(pending, Number(new FormData(e.currentTarget).get('value')))
            }}>
              <label>Value ({pending.stat.values.min} to {pending.stat.values.max})
                <input type="number" name="value" required min={pending.stat.values.min} max={pending.stat.values.max} />
              </label>
              <Actions close={close} label="Record stat" />
            </form>}
          </>}
        {error && <p role="alert">{error}</p>}
      </div>
    </Modal>}
  </section>
}

export function Tracker(props: MatchProps & { addPlayer: () => void }) {
  const { game, at, edit, addPlayer } = props
  const [dialog, show] = useState<'clock' | 'note' | 'sub' | null>(null)
  const { lineup } = matchState(game, at)
  const players = lineup.filter(Boolean).length
  const close = () => show(null)
  if (game.status === 'upcoming') return <section className="card">
    <Empty title={`Ready for ${gameStart(game.sport).toLowerCase()}`} icon={<Radio />}>
      <p>Start the game to track {game.rules.scoring && 'scores, '}playing time and substitutions. The clock stops at each break.</p>
      <p>{players} starters · {game.available.length - players} subs · {game.plan.length} changes planned</p>
      <button className="btn" onClick={addPlayer}><UserRoundPlus />Add player</button>
    </Empty>
  </section>
  return <div className="match-layout">
    <div className="stack">
      <section className="card live-card">
        <ScoreDisplay {...props} />
        <div className="live-controls">
          <div>
            <small>Period {game.clock.period} of {game.rules.periods} · {at === duration(game) ? 'Full time' :
              at === periodEnd(game) ? 'Break' : game.clock.since === null ? 'Paused' : 'Live'}</small>
            <button className="clock" aria-label="Adjust match clock" onClick={() => show('clock')}>
              <Timer />{timeText(at)}<Pencil />
            </button>
          </div>
          <ClockControl {...props} />
        </div>
      </section>
      <ChangeList {...props} dueOnly />
      <div className="row tracker-tools">
        <button className="btn" onClick={() => show('sub')} disabled={!players || players === game.available.length}>
          <ArrowLeftRight />Make a sub
        </button>
        <button className="btn" onClick={addPlayer}><UserRoundPlus />Add player</button>
        <button className="btn" onClick={() => show('note')}><MessageSquarePlus />Add note</button>
      </div>
      <Scoring {...props} />
      <CustomTracking {...props} lineup={lineup} />
    </div>
    <EventLog {...props} />
    {dialog === 'clock' && <EditTime {...props} close={close} />}
    {dialog === 'sub' && <ChangeEditor {...props} immediate close={close} />}
    {dialog === 'note' && <Modal title="Match note" close={close}>
      <form className="stack" onSubmit={e => {
        e.preventDefault()
        const text = String(new FormData(e.currentTarget).get('note')).trim()
        if (!text) {
          const field = e.currentTarget.querySelector('textarea')!
          field.setCustomValidity('Enter a note.')
          field.reportValidity()
          return
        }
        edit(g => g.events.push({ id: newId(), type: 'note', at: elapsed(g, Date.now()), text }))
        close()
      }}>
        <label>Private note<textarea rows={4} name="note" required maxLength={500} placeholder="What to work on next time…"
          onChange={e => e.target.setCustomValidity('')} /></label>
        <Actions close={close} label="Add note" />
      </form>
    </Modal>}
  </div>
}

export function Review(props: MatchProps & { editResult: () => void }) {
  const { squad, game, at, edit } = props
  const { seconds, played } = matchState(game, at)
  const totals = teamStats([game])
  return <div className={`match-layout${game.manualResult ? ' manual-review' : ''}`}>
    <div className="stack">
      <section className="card"><ScoreDisplay {...props} /></section>
      {game.scoreCorrection && <p className="notice">Final score corrected. Player stats and the match log still show the events recorded live.</p>}
      <CustomSummary squad={squad} games={[game]} />
      <section className="card rating-card">
        <div className="card-title">
          <h2>Player ratings</h2><span className="pill"><LockKeyhole />Private</span>
        </div>
        <p>Rate each performance from 1 to 3, with 3 the best. Tap again to clear a rating.</p>
        {game.available.map(id => {
          const p = matchPlayer(squad, game, id)
          return <div className="rating-row" key={id}>
            <Jersey design={squad} number={p.number} />
            <strong>{p.name}<small>{!timeKnown(game, id) ? played.has(id) ? 'Played · Time not tracked' : 'Not recorded' :
              played.has(id) ? `${timeText(seconds.get(id)!)} played` : 'Did not play'}</small></strong>
            <div className="row" role="group" aria-label={`Rate ${p.name}`}>
              {([1, 2, 3] as Rating[]).map(rating =>
                <button key={rating} aria-pressed={game.ratings[id] === rating} onClick={() => edit(g => {
                  if (g.ratings[id] === rating) delete g.ratings[id]
                  else g.ratings[id] = rating
                })}>{game.ratings[id] === rating && <Check />}{rating}</button>)}
            </div>
          </div>
        })}
        {!game.available.length && <p>No players were selected for this game.</p>}
      </section>
    </div>
    <div className="stack match-review">
      {game.manualResult && <section className="card pad stack">
        <h2>Entered after the game</h2>
        <p>Only the stats and minutes you provide are counted. You can add more at any time.</p>
        <button className="btn" onClick={props.editResult}><Pencil />Edit result &amp; stats</button>
      </section>}
      {Object.keys(totals).length > 0 && <section className="card">
        <div className="card-title"><h2>Team totals</h2></div>
        {reportKinds([game]).map(kind => totals[kind] !== undefined &&
          <div className="split stat-row" key={kind}><span>{statLabel(kind)}</span><strong>{totals[kind]}</strong></div>)}
      </section>}
      {!game.manualResult && <EventLog {...props} />}
    </div>
  </div>
}
