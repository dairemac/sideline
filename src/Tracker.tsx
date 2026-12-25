import { useState } from 'react'
import {
  ArrowLeftRight, Check, FastForward, LockKeyhole, MessageSquarePlus, Pause,
  Pencil, Play, Radio, Timer, Undo2,
} from 'lucide-react'
import {
  duration, elapsed, emptyScore, matchState, move, pause, periodEnd, result,
  scoreboard, scoreText, setClock, start, statNames, statTypes, timeText, total, undo,
} from './match.ts'
import { newId, playerById, teamName } from './model.ts'
import type { Game, Kind, MatchEvent, Rating, Score, Squad } from './model.ts'
import { ChangeEditor, ChangeList } from './Plan.tsx'
import { Actions, Empty, Jersey, Modal, TimeFields } from './ui.tsx'
import type { MatchProps } from './ui.tsx'

function ScoreDisplay({ game, squad }: Pick<MatchProps, 'game' | 'squad'>) {
  const scores = scoreboard(game)
  const outcome = result(game)
  return <div className="scoreboard">
    {(['us', 'them'] as const).map(side => <div key={side}>
      <span>{side === 'us' ? teamName(squad, game.teamId) : game.opponent}</span>
      {game.rules.scoring && <strong>{scoreText(scores[side])} <small>({total(scores[side], game.rules)})</small></strong>}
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

export function ClockControl({ game, edit, at }: Pick<MatchProps, 'game' | 'edit' | 'at'>) {
  const end = at >= periodEnd(game)
  const running = game.clock.since !== null && !end
  if (at >= duration(game)) return <span className="pill">Full time</span>
  return <button className="btn primary" onClick={() => edit(g => (running ? pause : start)(g, Date.now()))}>
    {running ? <><Pause />Pause</> : end ? <><FastForward />Next period</> : <><Play />Resume</>}
  </button>
}

function logText(squad: Squad, event: MatchEvent, lineup: Game['starting']) {
  const name = (id: string) => playerById(squad, id).name
  switch (event.type) {
    case 'note': return event.text
    case 'stat': return `${statNames[event.kind]} · ${event.playerId ? name(event.playerId) : event.side === 'us' ? 'Our team' : 'Opposition'}`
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
    const text = logText(squad, event, lineup)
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
        <div className="event-buttons">{statTypes(game.rules).map(kind =>
          <button key={kind} className={`btn ${kind}`} aria-label={`${side === 'us' ? 'Our' : 'Opposition'} ${statNames[kind]}`}
            onClick={() => {
              const time = elapsed(game, Date.now())
              if (side === 'us' && lineup.some(Boolean)) set({ kind, time })
              else record(side, kind, time, null)
            }}>{kind === 'two' ? '2 pts' : statNames[kind]}</button>)}</div>
      </div>)}
      {game.rules.scoring && <p className="hint">A goal is worth {game.rules.goalValue} {game.rules.goalValue === 1 ? 'point' : 'points'}. Totals are in brackets.</p>}
    </section>
    {pending && <Modal title={`${statNames[pending.kind]} at ${timeText(pending.time)}`} close={() => set(null)}>
      <div className="stack">
        <button className="btn primary" onClick={() => record('us', pending.kind, pending.time, null)}>Record without a player</button>
        <div className="player-grid">{lineup.filter(id => id !== null).map(id => {
          const p = playerById(squad, id)
          return <button className="btn" key={id} onClick={() => record('us', pending.kind, pending.time, id)}>
            <b>{p.number}</b> {p.name}
          </button>
        })}</div>
      </div>
    </Modal>}
  </>
}

export function Tracker(props: MatchProps) {
  const { game, at, edit } = props
  const [dialog, show] = useState<'clock' | 'note' | 'sub' | null>(null)
  const { lineup } = matchState(game, at)
  const players = lineup.filter(Boolean).length
  const close = () => show(null)
  if (game.status === 'upcoming') return <section className="card">
    <Empty title="Ready for throw-in" icon={<Radio />}>
      <p>Start the game to track {game.rules.scoring && 'scores, '}playing time and substitutions. The clock stops at each break.</p>
      <p>{players} starters · {game.available.length - players} subs · {game.plan.length} changes planned</p>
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
        <button className="btn" onClick={() => show('note')}><MessageSquarePlus />Add note</button>
      </div>
      <Scoring {...props} />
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

export function Review(props: MatchProps) {
  const { squad, game, at, edit } = props
  const { seconds, played } = matchState(game, at)
  return <div className="match-layout">
    <div className="stack">
      <section className="card"><ScoreDisplay {...props} /></section>
      <section className="card rating-card">
        <div className="card-title">
          <h2>Player ratings</h2><span className="pill"><LockKeyhole />Private</span>
        </div>
        <p>Rate each performance from 1 to 3, with 3 the best. Tap again to clear a rating.</p>
        {game.available.map(id => {
          const p = playerById(squad, id)
          return <div className="rating-row" key={id}>
            <Jersey kit={squad.kit} number={p.number} />
            <strong>{p.name}<small>{game.manualResult ? 'Time not tracked' : played.has(id) ? `${timeText(seconds.get(id)!)} played` : 'Did not play'}</small></strong>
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
    {game.manualResult ? <div className="card pad"><p>This result was entered manually. No individual scores or minutes were recorded.</p></div> :
      <EventLog {...props} />}
  </div>
}

export function ResultForm({ game, squad, save, close }: {
  game: Game; squad: Squad; save: (result: { us: Score; them: Score }) => void; close: () => void
}) {
  return <Modal title="Enter result" close={close}>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      const data = new FormData(e.currentTarget)
      const score = (side: string) => ({
        ...emptyScore(), goal: Number(data.get(`${side}-goal`)), point: Number(data.get(`${side}-point`)),
      })
      save({ us: score('us'), them: score('them') })
    }}>
      <p>Finish without the live tracker. Starters count as appearances but no minutes are assumed. Include two-pointers in the points total.</p>
      {game.rules.scoring && (['us', 'them'] as const).map(side => <fieldset key={side}>
        <legend>{side === 'us' ? teamName(squad, game.teamId) : game.opponent}</legend>
        <div className="pair">
          <label>Goals<input name={`${side}-goal`} type="number" required min={0} max={999} defaultValue={game.manualResult?.[side].goal ?? 0} /></label>
          <label>Points<input name={`${side}-point`} type="number" required min={0} max={999} defaultValue={game.manualResult?.[side].point ?? 0} /></label>
        </div>
      </fieldset>)}
      <Actions close={close} label="Save result" />
    </form>
  </Modal>
}
