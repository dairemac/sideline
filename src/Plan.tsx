import { useState } from 'react'
import {
  ArrowDown, ArrowRight, ArrowUp, Check, Clock3, Info, Pencil, Plus, Repeat2, Trash2, WandSparkles,
} from 'lucide-react'
import { changePlayer, duration, elapsed, matchState, timeText } from './match.ts'
import { matchPlayer, newId } from './model.ts'
import type { Change, Game } from './model.ts'
import { canApply, forecast, suggest } from './rotations.ts'
import { hasKeeper, playingArea } from './sports.ts'
import { Actions, Empty, Modal, TimeFields } from './ui.tsx'
import type { MatchProps } from './ui.tsx'

export function ChangeEditor({ game, squad, edit, at, current, immediate, close }: MatchProps & {
  current?: Change; immediate?: boolean; close: () => void
}) {
  const [when, setWhen] = useState(current?.at ?? Math.min(at + 300, Math.floor((at + duration(game)) / 2)))
  const validTime = when >= 0 && when < duration(game)
  const { lineup } = immediate ? matchState(game, at) : forecast(game, at, when, current?.id)
  const field = lineup.filter(id => id !== null)
  const bench = game.available.filter(id => !lineup.includes(id))
  const label = (id: string) => {
    const p = matchPlayer(squad, game, id)
    return `${p.number}. ${p.name}`
  }
  const title = immediate ? 'Make a sub' : current ? 'Edit change' : 'Plan a change'
  return <Modal title={title} close={close}>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      const data = new FormData(e.currentTarget)
      const off = String(data.get('off'))
      const on = String(data.get('on'))
      edit(g => {
        if (immediate) changePlayer(g, lineup.indexOf(off), on, Date.now())
        else {
          g.plan = g.plan.filter(p => p.id !== current?.id)
          g.plan.push({ id: current?.id ?? newId(), at: when, off, on })
        }
      })
      close()
    }}>
      {!immediate && <>
        <p>Use match time, excluding breaks. The player lists reflect earlier planned changes.</p>
        <TimeFields value={when} set={setWhen} max={duration(game) - 1} />
        {!validTime && <p role="alert">Choose a time before {timeText(duration(game))}.</p>}
        {game.status === 'live' && when <= at && <p className="notice warning">This change will be due immediately.</p>}
      </>}
      <label>Coming off<select name="off" required defaultValue={current?.off ?? ''} key={`off-${field.join()}`}>
        <option value="">Choose a player on the {playingArea(game.sport)}</option>
        {field.map(id => <option key={id} value={id}>{label(id)}</option>)}
      </select></label>
      <label>Going on<select name="on" required defaultValue={current?.on ?? ''} key={`on-${bench.join()}`}>
        <option value="">Choose a substitute</option>
        {bench.map(id => <option key={id} value={id}>{label(id)}</option>)}
      </select></label>
      <Actions close={close} label={immediate ? 'Confirm sub' : 'Save change'} disabled={!immediate && !validTime} />
    </form>
  </Modal>
}

function Suggestion({ game, at, edit, close }: MatchProps & { close: () => void }) {
  const [interval, setInterval] = useState(0)
  const plan = suggest(game, at, interval)
  const times = [...forecast({ ...game, plan }, at).seconds.values()]
  const low = Math.min(...times)
  const high = Math.max(...times)
  return <Modal title="Suggest rotations" close={close}>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      edit(g => { g.plan = plan })
      close()
    }}>
      <p>Share time across everyone{hasKeeper(game.sport) && ', including the goalkeeper'}. Live suggestions take minutes already played into account.</p>
      <label>Rotation timing<select value={interval} onChange={e => setInterval(Number(e.target.value))}>
        <option value={0}>Equal playing time</option>
        {[3, 5, 7.5, 10, 15, 20].map(n => <option key={n} value={n * 60}>Every {n} minutes</option>)}
      </select></label>
      {plan.length ? <div className="notice">
        <strong>{new Set(plan.map(p => p.at)).size} rotations · {plan.length} substitutions</strong>
        <p>Projected time: {timeText(low)}{low !== high ? ` to ${timeText(high)}` : ' each'}.</p>
      </div> : <p className="notice warning">No changes fit in the remaining time. Try a shorter interval.</p>}
      {!!game.plan.length && <p className="hint"><Info />This replaces pending changes only. You can still edit each one.</p>}
      <Actions close={close} label="Use plan" disabled={!plan.length} />
    </form>
  </Modal>
}

function apply(game: Game, change: Change, now: number) {
  const { lineup } = matchState(game, elapsed(game, now))
  changePlayer(game, lineup.indexOf(change.off), change.on, now, change.id)
}

export function ChangeList(props: MatchProps & { dueOnly?: boolean }) {
  const { game, squad, edit, at, dueOnly } = props
  const [editing, setEditing] = useState<Change | null>(null)
  const { changes, invalid } = forecast(game, at)
  const { lineup } = matchState(game, at)
  const live = game.status === 'live'
  const times = [...new Set(changes.filter(p => !dueOnly || p.at <= at).map(p => p.at))]
  return <>
    {times.map(time => {
      const group = changes.filter(p => p.at === time)
      const due = live && time <= at
      const allValid = group.every(p => !invalid.has(p.id))
      return <section className={`card rotation${due ? ' due' : ''}`} key={time}>
        <div className="card-title">
          <h3 className="row"><Clock3 />{timeText(time)} {due && <span className="pill">Due</span>}</h3>
          {due && allValid && group.length > 1 && time === times[0] &&
            <button className="btn small primary" onClick={() => edit(g => {
              const now = Date.now()
              for (const change of group) apply(g, change, now)
            })}><Check />Confirm all {group.length}</button>}
        </div>
        {group.map(p => <div key={p.id} className="change-row">
          <div className="change-players">
            <span><ArrowDown />{matchPlayer(squad, game, p.off).name}</span><ArrowRight />
            <span><ArrowUp />{matchPlayer(squad, game, p.on).name}</span>
            {invalid.has(p.id) && <small>Line-up changed. Edit or skip this sub.</small>}
          </div>
          <div className="row">
            {live && canApply(lineup, p) && <button className="btn small" onClick={() => edit(g => apply(g, p, Date.now()))}>
              {due ? 'Confirm' : 'Do now'}
            </button>}
            <button className="icon" aria-label="Edit change" title="Edit change" onClick={() => setEditing(p)}><Pencil /></button>
            <button className="icon" aria-label={live ? 'Skip change' : 'Delete change'} title={live ? 'Skip' : 'Delete'}
              onClick={() => edit(g => { g.plan = g.plan.filter(c => c.id !== p.id) })}>{live ? 'Skip' : <Trash2 />}</button>
          </div>
        </div>)}
      </section>
    })}
    {editing && <ChangeEditor {...props} current={editing} close={() => setEditing(null)} />}
  </>
}

export function Plan(props: MatchProps) {
  const { game, squad, at } = props
  const [dialog, show] = useState<'plan' | 'suggest' | null>(null)
  const { seconds, invalid } = forecast(game, at)
  const { lineup, seconds: actual } = matchState(game, at)
  const onPitch = lineup.filter(Boolean).length
  const ready = !!onPitch && onPitch < game.available.length && at < duration(game)
  const close = () => show(null)
  return <div className="match-layout">
    <div className="stack">
      <div className="split plan-tools">
        <h2>Rotations</h2>
        <div className="row">
          <button className="btn" disabled={!ready} onClick={() => show('suggest')}><WandSparkles />Suggest</button>
          <button className="btn primary" disabled={!ready} onClick={() => show('plan')}><Plus />Add change</button>
        </div>
      </div>
      {!ready && <p className="notice warning">{at >= duration(game) ? 'Full time reached.' :
        'Choose a starting team and leave at least one player on the bench to plan substitutions.'}</p>}
      {!!invalid.size && <p className="notice warning">The current line-up conflicts with {invalid.size} planned changes. These are excluded from projected time.</p>}
      {!game.plan.length ? <section className="card"><Empty icon={<Repeat2 />} title="No changes planned">
        <p>Choose Suggest for equal playing time, or add your own substitutions. Nothing happens without your confirmation.</p>
      </Empty></section> : <ChangeList {...props} />}
    </div>
    <section className="card forecast">
      <div className="card-title"><h2>Projected time</h2><small>{timeText(duration(game))} match</small></div>
      <p className="hint"><Info />Time on the {playingArea(game.sport)} if you follow this plan. Dark green shows actual time played.</p>
      {game.available.map(id => <div key={id} className="time-row">
        <div className="split"><strong>{matchPlayer(squad, game, id).name}</strong><span>{timeText(seconds.get(id)!)}</span></div>
        <div className="bar">
          <span style={{ width: `${seconds.get(id)! / duration(game) * 100}%` }} />
          <span style={{ width: `${actual.get(id)! / duration(game) * 100}%` }} />
        </div>
      </div>)}
    </section>
    {dialog === 'plan' && <ChangeEditor {...props} close={close} />}
    {dialog === 'suggest' && <Suggestion {...props} close={close} />}
  </div>
}
