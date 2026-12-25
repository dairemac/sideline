import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointer } from 'react'
import {
  ArrowLeftRight, ArrowRight, Check, ChevronDown, Clock3, Eraser, GripVertical, Hand,
  ListChecks, Plus, Shuffle, UserRoundPlus, WandSparkles, X,
} from 'lucide-react'
import { autoPick, changePlayer, layouts, matchState, setAvailable, slots, timeText } from './match.ts'
import { eligible, playerById, teamName } from './model.ts'
import { forecast } from './rotations.ts'
import { Actions, Confirm, Jersey, Modal, shortName } from './ui.tsx'
import type { MatchProps } from './ui.tsx'

function FieldLines() {
  return <svg className="field-lines" aria-hidden="true" viewBox="0 0 800 600" preserveAspectRatio="none">
    <g stroke="currentColor" strokeWidth="1.5" fill="none">
      <rect x="27" y="22" width="746" height="556" />
      {[0, 1].map(half => <g key={half} transform={half ? 'translate(0 600) scale(1 -1)' : ''}>
        <path d="M27 76H773M27 104H773M27 202H773" opacity=".72" />
        <path d="M27 280H773" strokeDasharray="9 9" opacity=".7" />
        <path d="M310 22V76H490V22M356 22V41H444V22" />
        <path d="M319 104Q400 182 481 104" />
        <path d="M369 22V10H431V22" strokeWidth="3" />
        <circle fill="currentColor" cx="400" cy="66" r="2.5"/>
      </g>)}
      <path d="M27 300H773" />
      <ellipse cx="400" cy="300" rx="57" ry="43" />
      <circle cx="400" cy="300" r="3" fill="currentColor" />
    </g>
  </svg>
}

type AvailabilityProps = MatchProps & { close: () => void }

export function Availability({ squad, game, edit, at, close }: AvailabilityProps) {
  const [ids, set] = useState(game.available)
  const locked = game.status === 'live' ? matchState(game, at).played : new Set<string>()
  const players = squad.players.filter(p => !p.archived || game.available.includes(p.id))
  const removed = game.plan.filter(p => !ids.includes(p.off) || !ids.includes(p.on)).length
  return <Modal title="Match squad" close={close}>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      edit(g => setAvailable(g, ids))
      close()
    }}>
      <p>Tick everyone available for this game. {game.status === 'live' && 'Players who have played stay on the record.'}</p>
      <div className="split">
        <strong>{ids.length} available</strong>
        <div className="row">
          {squad.teams.length > 1 && <button className="link" type="button"
            onClick={() => set([...new Set([...locked, ...eligible(squad, game.teamId).map(p => p.id)])])}>Team only</button>}
          <button className="link" type="button" onClick={() => set(players.map(p => p.id))}>All</button>
          <button className="link" type="button" onClick={() => set([...locked])}>None</button>
        </div>
      </div>
      <div className="choice-list">{players.map(p => <label className="check" key={p.id}>
        <input type="checkbox" checked={ids.includes(p.id)} disabled={locked.has(p.id)}
          onChange={e => set(e.target.checked ? [...ids, p.id] : ids.filter(id => id !== p.id))} />
        #{p.number} {p.name}
        <small>{squad.teams.length > 1 ? teamName(squad, p.teamId) : p.position}</small>
      </label>)}</div>
      {!!removed && <p className="notice warning">This removes {removed} planned changes involving unavailable players.</p>}
      <Actions close={close} label="Save availability" />
    </form>
  </Modal>
}

type Drag = { from: string; target: string; x: number; y: number }

// Slot numbers identify positions, UUIDs identify players on the bench.
function usePicking(pick: (key: string) => void, swap: (from: string, to: string) => void) {
  const origin = useRef<{ x: number; y: number } | null>(null)
  const ignoreClick = useRef(false)
  const [drag, setDrag] = useState<Drag | null>(null)
  function destination(event: ReactPointer) {
    return document.elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('[data-pick]')?.dataset.pick ?? ''
  }
  function handlers(key: string) {
    return {
      'data-pick': key,
      onClick: (event: React.MouseEvent) => {
        if (!ignoreClick.current || event.detail === 0) pick(key)
        ignoreClick.current = false
      },
      onPointerDown: (event: ReactPointer<HTMLButtonElement>) => {
        if (event.button !== 0 || !event.isPrimary) return
        ignoreClick.current = false
        event.currentTarget.setPointerCapture(event.pointerId)
        origin.current = { x: event.clientX, y: event.clientY }
      },
      onPointerMove: (event: ReactPointer) => {
        if (!origin.current || !event.isPrimary) return
        const { clientX: x, clientY: y } = event
        if (Math.hypot(origin.current.x - x, origin.current.y - y) < 6 && !drag) return
        ignoreClick.current = true
        if (y < 50 || y > innerHeight - 50) window.scrollBy(0, y < 50 ? -14 : 14)
        setDrag({ from: key, target: destination(event), x, y })
      },
      onPointerUp: (event: ReactPointer) => {
        if (!event.isPrimary) return
        const target = destination(event)
        if (ignoreClick.current && target && target !== key) swap(key, target)
        setDrag(null)
        origin.current = null
      },
      onPointerCancel: () => { setDrag(null); origin.current = null },
    }
  }
  return { handlers, drag }
}

export function Lineup(props: MatchProps & { plan: () => void; addPlayers: () => void }) {
  const { game, squad, at, edit, plan, addPlayers } = props
  const live = game.status === 'live'
  const finished = game.status === 'finished'
  const { lineup, seconds } = matchState(game, at)
  const [tab, setTab] = useState('Bench')
  const [selected, select] = useState('')
  const [dialog, show] = useState<'clear' | 'auto' | 'manage' | null>(null)
  const pitch = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const starters = lineup.filter(id => id !== null)
  const bench = game.available.filter(id => !starters.includes(id))
  const out = squad.players.filter(p => !p.archived && !game.available.includes(p.id)).map(p => p.id)
  const tabs = [
    { name: 'Bench', ids: bench }, { name: 'Playing', ids: starters }, { name: 'Out', ids: out },
  ]
  const players = tabs.find(t => t.name === tab)!.ids.map(id => playerById(squad, id))
  const isSlot = (key: string) => /^\d+$/.test(key)
  const getId = (key: string) => isSlot(key) ? lineup[Number(key)] : key
  const close = () => show(null)
  const keeperKit = squad.kit === 'Gold' ? 'Black' : 'Gold'
  const { changes, invalid } = forecast(game, at)
  const next = changes[0]
  const nextCount = changes.filter(p => p.at === next.at).length
  const due = live && next && next.at <= at

  function swap(from: string, to: string) {
    select('')
    if (finished || from === to) return
    if (!isSlot(from) && !isSlot(to)) {
      if (to !== 'bench') select(to)
      return
    }
    const emptySource = isSlot(from) && !getId(from)
    const slot = Number(isSlot(to) && !emptySource ? to : from)
    const on = to === 'bench' ? null : isSlot(to) && !emptySource ? getId(from) : getId(to)
    if (lineup[slot] !== on) edit(g => changePlayer(g, slot, on, Date.now()))
  }

  function pick(key: string) {
    if (selected) return swap(selected, key)
    select(key)
    if (isSlot(key)) setTab('Bench')
    if (window.innerWidth < 800) {
      if (!isSlot(key)) pitch.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      else if (!getId(key)) list.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }
  }

  const { drag, handlers } = usePicking(pick, swap)
  const active = drag?.from ?? selected
  const focusId = getId(active)
  const selectedPlayer = focusId ? playerById(squad, focusId) : null
  const auto = () => { edit(g => { g.starting = autoPick(g, squad) }); select('') }
  const flag = (key: string) => `${active === key ? ' picked' : ''}${drag?.target === key ? ' drop' : ''}`

  return <div className="match-layout lineup">
    <section className="card field-card">
      <div className="card-title">
        <h2>{live ? 'On the pitch' : finished ? 'Final line-up' : 'Starting team'}
          <span className="count">{starters.length}/{game.rules.size}</span>
        </h2>
        {!live && !finished && <div className="row pitch-tools">
          <div className="formation">
            <select aria-label="Formation" value={game.formation.join('-')}
              onChange={e => edit(g => { g.formation = layouts(game.rules.size)[e.target.selectedIndex] })}>
              {layouts(game.rules.size).map(layout => <option key={layout.join()}>{layout.join('-')}</option>)}
            </select><ChevronDown />
          </div>
          <button className="btn small" disabled={!game.available.length}
            onClick={() => starters.length ? show('auto') : auto()}><WandSparkles />Auto-pick</button>
          <button className="icon" title="Clear line-up" aria-label="Clear line-up"
            disabled={!starters.length} onClick={() => show('clear')}><Eraser /></button>
        </div>}
        {(live || finished) && <strong className="clock">{timeText(at)}</strong>}
      </div>
      <div className={`pitch rows-${game.formation.length + 1}`} ref={pitch}>
        <FieldLines />
        {slots(game.formation).map(({ column, length, row, position }, index) => {
          const key = String(index)
          const id = lineup[index]
          const player = id ? playerById(squad, id) : null
          const x = 50 + (column - (length - 1) / 2) * (length === 2 ? 34 : 84 / length)
          const y = 89 - 77 * row / game.formation.length
          const label = player ? `#${player.number} ${player.name}, ${position}` : `Empty ${position} ${index + 1}`
          return <button key={key} className={`slot${flag(key)}`} style={{ left: `${x}%`, top: `${y}%` }}
            disabled={finished} aria-label={label} title={label} aria-pressed={active === key}
            {...(!finished && handlers(key))}>
            {player ? <><Jersey kit={index === 0 ? keeperKit : squad.kit} number={player.number} />
              <span>{shortName(player.name)}</span></> :
              <><b><Plus /></b><span>{position}</span></>}
          </button>
        })}
      </div>
    </section>
    <aside className="side-stack">
      <section ref={list} className={`card squad-panel${flag('bench')}`} data-pick="bench">
        <div className="card-title">
          <h2>Match squad<span className="count">{game.available.length}</span></h2>
          {!finished && <button className="link" onClick={() => { select(''); show('manage') }}>
            <ListChecks />Manage
          </button>}
        </div>
        <div className="segments">
          {tabs.map(t => <button key={t.name} aria-pressed={tab === t.name}
            onClick={() => { setTab(t.name); select('') }}>{t.name} <b>{t.ids.length}</b></button>)}
        </div>
        <div className="bench-list">
          {players.map(p => {
            const slot = lineup.indexOf(p.id)
            const key = slot < 0 ? p.id : String(slot)
            const selectable = !finished && tab !== 'Out'
            return <button key={p.id} className={`sub-row${flag(key)}`} disabled={finished}
              {...(selectable ? handlers(key) : { onClick: () => show('manage') })}>
              {selectable && <GripVertical className="grip" />}
              <Jersey kit={slot === 0 ? keeperKit : squad.kit} number={p.number} />
              <span><strong>{p.name}</strong><small>{p.position}</small></span>
              {live || finished ? <b className="clock">{timeText(seconds.get(p.id) ?? 0)}</b> :
                tab === 'Out' ? <UserRoundPlus /> : active === key ? <Check /> : <ArrowLeftRight />}
            </button>
          })}
          {!players.length && <div className="empty compact">
            <p>{!game.available.length ? 'Nobody available yet' : tab === 'Bench' ? 'No substitutes on the bench' :
              tab === 'Playing' ? 'No players picked yet' : 'Everyone is available'}</p>
            {!finished && !game.available.length &&
              <button className="btn small" onClick={squad.players.some(p => !p.archived) ? () => show('manage') : addPlayers}>
                <UserRoundPlus />Choose players
              </button>}
          </div>}
        </div>
        {!finished && <div className="picker-help">
          {selected && !drag ? <div className="split">
            <strong>{selectedPlayer?.name ?? 'Empty position'} selected</strong>
            {selectedPlayer && isSlot(selected) && <button className="link" onClick={() => swap(selected, 'bench')}>To bench</button>}
            <button className="icon" onClick={() => select('')} aria-label="Clear selection"><X /></button>
          </div> : <p className="hint"><Hand />Drag players onto the pitch or tap two players to swap.</p>}
        </div>}
      </section>
      {!finished && <button className={`card rotation-link${due || invalid.size ? ' attention' : ''}`} onClick={plan}>
        <span className="symbol">{next ? <Clock3 /> : <Shuffle />}</span>
        <span>
          <strong>{invalid.size ? 'Review sub plan' : due ? 'Changes due now' : next ? 'Next rotation' : 'Plan substitutions'}</strong>
          <small>{invalid.size ? `${invalid.size} changes need attention` : next ?
            `${nextCount} ${nextCount === 1 ? 'sub' : 'subs'} at ${timeText(next.at)}` : 'Suggest equal playing time'}</small>
        </span>
        <ArrowRight />
      </button>}
    </aside>
    {drag && selectedPlayer && <div className="drag-ghost" style={{ left: drag.x, top: drag.y }}>
      <Jersey kit={squad.kit} number={selectedPlayer.number} />
    </div>}
    {dialog === 'manage' && <Availability {...props} close={close} />}
    {dialog === 'auto' && <Confirm title="Auto-pick the team?" close={close} label="Auto-pick" confirm={auto}>
      <p>Use preferred positions, giving priority to players with fewer starts in this sport. Check any planned changes afterwards.</p>
    </Confirm>}
    {dialog === 'clear' && <Confirm title="Clear the line-up?" close={close} label="Clear line-up" confirm={() => {
      edit(g => g.starting.fill(null))
      select('')
    }}><p>Move everyone to the bench. Your sub plan will stay available to edit.</p></Confirm>}
  </div>
}
