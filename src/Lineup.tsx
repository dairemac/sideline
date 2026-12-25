import { useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointer } from 'react'
import {
  ArrowLeftRight, ArrowRight, Check, ChevronDown, Clock3, Copy, Eraser, GripVertical, Hand,
  Plus, Shuffle, UserRoundPlus, WandSparkles, X,
} from 'lucide-react'
import { autoPick, changePlayer, copyLineup, lineupSources, matchState, setAvailable, timeText } from './match.ts'
import { eligible, matchPlayer, matchPool, rosterLabel, teamName } from './model.ts'
import type { Game, Sport } from './model.ts'
import { forecast } from './rotations.ts'
import { hasKeeper, layouts, playingArea, preferredPosition, slots, sportFamily } from './sports.ts'
import { timeKnown } from './stats.ts'
import { Actions, Confirm, dateLabel, ExpandButton, FullScreen, Jersey, Modal } from './ui.tsx'
import type { MatchProps } from './ui.tsx'

export function FieldLines({ sport }: { sport: Sport }) {
  return <svg className="field-lines" aria-hidden="true" viewBox="0 0 800 600" preserveAspectRatio="none">
    <g stroke="currentColor" strokeWidth="1.5" fill="none">
      <rect x="27" y="22" width="746" height="556" />
      {[0, 1].map(half => <g key={half} transform={half ? 'translate(0 600) scale(1 -1)' : ''}>
        {sport === 'Rugby' ? <>
          <path d="M27 57H773M27 165H773M372 41V73M428 41V73" />
          <path d="M27 251H773M27 81H773M80 57V300M720 57V300M185 57V300M615 57V300" strokeDasharray="12 9" />
        </> : sport === 'Basketball' ? <>
          <path d="M278 22V137H522V22M62 22V75Q400 362 738 75V22" />
          <ellipse cx="400" cy="137" rx="89" ry="36" />
          <path d="M356 48H444" strokeWidth="4" />
          <ellipse cx="400" cy="57" rx="12" ry="8" strokeWidth="4" />
        </> : sport === 'Soccer' ? <>
          <path d="M182 22V112H618V22M295 22V54H505V22M352 22V12H448V22M335 112Q400 152 465 112" />
          <circle fill="currentColor" cx="400" cy="82" r="3"/>
        </> : <>
          <path d="M27 76H773M27 104H773M27 202H773" opacity=".72" />
          <path d="M27 280H773" strokeDasharray="9 9" opacity=".7" />
          <path d="M310 22V76H490V22M356 22V41H444V22" />
          <path d="M319 104Q400 182 481 104" />
          <path d="M369 22V10H431V22" strokeWidth="3" />
          <circle fill="currentColor" cx="400" cy="66" r="2.5"/>
        </>}
      </g>)}
      <path d="M27 300H773" />
      {sport !== 'Rugby' && <>
        <ellipse cx="400" cy="300" rx="57" ry="43" />
        <circle cx="400" cy="300" r="3" fill="currentColor" />
      </>}
    </g>
  </svg>
}

type AvailabilityProps = MatchProps & { close: () => void }

export function Availability({ squad, game, edit, at, close }: AvailabilityProps) {
  const [ids, set] = useState(game.available)
  const locked = game.status === 'live' ? matchState(game, at).played : new Set<string>()
  const players = matchPool(squad, game)
  const removed = game.plan.filter(p => !ids.includes(p.off) || !ids.includes(p.on)).length
  return <Modal title="Player availability" close={close}>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      edit(g => setAvailable(g, ids, squad))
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
        {rosterLabel(squad, p)}
        <small>{!('teamId' in p) ? 'This game only' : squad.teams.length > 1 ? teamName(squad, p.teamId) : preferredPosition(game.sport, p.position)}</small>
      </label>)}</div>
      {!!removed && <p className="notice warning">This removes {removed} planned changes involving unavailable players.</p>}
      <Actions close={close} label="Save availability" />
    </form>
  </Modal>
}

function CopyLineup({ game, squad, sources, edit, close }: MatchProps & { sources: Game[]; close: () => void }) {
  const [sourceId, choose] = useState(sources[0].id)
  const source = sources.find(g => g.id === sourceId)!
  const picks = copyLineup(game, source)
  const places = slots(picks.formation, game.sport)
  const roles = [...new Set(places.map(p => p.position))]
  const count = picks.starting.filter(Boolean).length
  const name = (id: string) => {
    const player = matchPlayer(squad, source, id)
    return 'teamId' in player ? player.name : `${player.name} (guest)`
  }
  const omitted = source.starting.filter(id => id !== null).filter(id => !picks.starting.includes(id))
  const unavailable = omitted.filter(id => !game.available.includes(id))
  const benched = omitted.filter(id => game.available.includes(id))
  const conflicts = forecast({ ...game, ...picks }, 0).invalid.size
  return <Modal title="Copy line-up" close={close}>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      edit(g => Object.assign(g, picks))
      close()
    }}>
      <label>Copy from<select value={sourceId} onChange={e => choose(e.target.value)}>
        {sources.map((g, i) => <option key={g.id} value={g.id}>
          {g.status === 'finished' ? i === 0 ? 'Last game · ' : '' : g.status === 'live' ? 'Live · ' : 'Fixture · '}
          {g.opponent} · {dateLabel(g.date, true)} {g.date.slice(11)}
        </option>)}
      </select></label>
      <div className="copy-preview" aria-live="polite">
        <p>{source.sport} · {source.rules.size}-a-side vs {source.opponent}</p>
        {(game.rules.size !== source.rules.size || sportFamily(game.sport) !== sportFamily(source.sport)) &&
          <p>Fitted to this game’s {game.rules.size}-a-side formation.</p>}
        <strong>{count}/{game.rules.size} starters · {picks.formation.join('-')}</strong>
        {roles.map(role => <div key={role}>
          <small>{role}</small>
          <span>{picks.starting.flatMap((id, i) => places[i].position === role ? [id ? name(id) : 'Open'] : []).join(', ')}</span>
        </div>)}
        {!!unavailable.length && <p>Not available for this game: {unavailable.map(name).join(', ')}.</p>}
        {!!benched.length && <p>On the bench for this format: {benched.map(name).join(', ')}.</p>}
      </div>
      {!count ? <p className="notice warning">No starters are available. Choose another game or update availability in Manage.</p> : <>
        <p>{game.starting.some(Boolean) && 'This replaces the current starters. '}Availability and planned substitutions stay unchanged.</p>
        {!!conflicts && <p className="notice warning">Review the sub plan afterwards. Some changes won’t fit this line-up.</p>}
      </>}
      <Actions close={close} label="Use line-up" disabled={!count} />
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
        if ((y < 50 || y > innerHeight - 50) && !event.currentTarget.closest('dialog'))
          window.scrollBy(0, y < 50 ? -14 : 14)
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

export function Lineup(props: MatchProps & { plan: () => void; addPlayer: () => void }) {
  const { game, squad, at, edit, plan, addPlayer } = props
  const live = game.status === 'live'
  const finished = game.status === 'finished'
  const { lineup, seconds } = matchState(game, at)
  const [tab, setTab] = useState('Bench')
  const [selected, select] = useState('')
  const [display, expand] = useState<'pitch' | 'bench' | null>(null)
  const [dialog, show] = useState<'clear' | 'auto' | 'manage' | 'copy' | null>(null)
  const pitch = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const starters = lineup.filter(id => id !== null)
  const bench = game.available.filter(id => !starters.includes(id))
  const out = matchPool(squad, game).filter(p => !game.available.includes(p.id)).map(p => p.id)
  const sources = lineupSources(squad, game)
  const tabs = [
    { name: 'Bench', ids: bench }, { name: 'Playing', ids: starters }, { name: 'Out', ids: out },
  ]
  const players = tabs.find(t => t.name === tab)!.ids.map(id => matchPlayer(squad, game, id))
  const isSlot = (key: string) => /^\d+$/.test(key)
  const getId = (key: string) => isSlot(key) ? lineup[Number(key)] : key
  const close = () => show(null)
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
    if (display && isSlot(key) && !getId(key)) expand('bench')
    if (!display && window.innerWidth < 800) {
      if (!isSlot(key)) pitch.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      else if (!getId(key)) list.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }
  }

  const { drag, handlers } = usePicking(pick, swap)
  const active = drag?.from ?? selected
  const focusId = getId(active)
  const selectedPlayer = focusId ? matchPlayer(squad, game, focusId) : null
  const auto = () => { edit(g => { g.starting = autoPick(g, squad) }); select('') }
  const flag = (key: string) => `${active === key ? ' picked' : ''}${drag?.target === key ? ' drop' : ''}`

  const keeper = hasKeeper(game.sport)
  const formations = layouts(game.rules.size, game.sport)
  const field = <div className={`pitch rows-${game.formation.length + Number(keeper)}`} data-sport={game.sport} ref={pitch}>
    <FieldLines sport={game.sport} />
    {slots(game.formation, game.sport).map(({ x, y, position, columns }, index) => {
      const key = String(index)
      const id = lineup[index]
      const player = id ? matchPlayer(squad, game, id) : null
      const label = player ? `#${player.number} ${player.name}, ${position}` : `Empty ${position} ${index + 1}`
      const spot: CSSProperties & { '--x': string; '--y': string } = { '--x': `${x}%`, '--y': `${y}%` }
      return <button key={key} className={`slot${flag(key)}`} style={spot} data-columns={columns}
        disabled={finished} aria-label={label} title={label} aria-pressed={active === key}
        {...(!finished && handlers(key))}>
        {player ? <><Jersey design={squad} keeper={position === 'Goalkeeper'} number={player.number} />
          <span>{player.name}</span></> :
          <><b><Plus /></b><span>{position}</span></>}
      </button>
    })}
  </div>
  const ghost = drag && selectedPlayer && <div className="drag-ghost" style={{ left: drag.x, top: drag.y }}>
    <Jersey design={squad} keeper={keeper && active === '0'} number={selectedPlayer.number} />
  </div>

  return <div className="match-layout lineup">
    <section className="card field-card">
      <div className="card-title">
        <h2>{live ? `On the ${playingArea(game.sport)}` : finished && !game.manualResult ? 'Final line-up' : 'Starting team'}
          <span className="count">{starters.length}/{game.rules.size}</span>
        </h2>
        {!live && !finished && <div className="row pitch-tools">
          <div className="formation">
            <select aria-label="Formation" value={game.formation.join('-')} disabled={formations.length === 1}
              onChange={e => edit(g => { g.formation = formations[e.target.selectedIndex] })}>
              {formations.map(layout => <option key={layout.join()}>{layout.join('-')}</option>)}
            </select><ChevronDown />
          </div>
          <button className="btn small" disabled={!game.available.length}
            onClick={() => starters.length ? show('auto') : auto()}><WandSparkles />Auto-pick</button>
          <button className="btn small" aria-label="Copy line-up" disabled={!sources.length}
            title={sources.length ? 'Copy a starting line-up' : 'No other line-ups for this team yet'}
            onClick={() => { select(''); show('copy') }}><Copy /><span>Copy<span className="copy-detail"> line-up</span></span></button>
          <button className="icon" title="Clear line-up" aria-label="Clear line-up"
            disabled={!starters.length} onClick={() => show('clear')}><Eraser /></button>
        </div>}
        {(live || finished) && !game.manualResult && <strong className="clock">{timeText(at)}</strong>}
        <ExpandButton open={() => expand(selected && !isSlot(selected) ? 'bench' : 'pitch')} />
      </div>
      {display ? <FullScreen title={`${teamName(squad, game.teamId)} vs ${game.opponent}`} close={() => expand(null)}
        tools={<>
          {live && <strong className="clock">{timeText(at)}</strong>}
          <button className="btn" aria-pressed={display === 'bench'} onClick={() => expand(display === 'bench' ? 'pitch' : 'bench')}>
            Bench {bench.length}
          </button>
        </>}>
        <div className="expanded-lineup">
          {field}
          {display === 'bench' && <div className={`row bench-strip${flag('bench')}`} data-pick="bench">
            {selectedPlayer && isSlot(selected) &&
              <button className="btn" onClick={() => swap(selected, 'bench')}>To bench</button>}
            {!bench.length && <p>No substitutes on the bench</p>}
            {bench.map(id => {
              const player = matchPlayer(squad, game, id)
              return <button key={id} className={`btn${flag(id)}`} disabled={finished} aria-pressed={active === id}
                {...(!finished && handlers(id))}>
                {!finished && <GripVertical className="grip" />}
                <Jersey design={squad} number={player.number} /><span>{player.name}</span>
              </button>
            })}
          </div>}
          {ghost}
        </div>
      </FullScreen> : field}
    </section>
    <aside className="side-stack">
      <section ref={list} className={`card squad-panel${flag('bench')}`} data-pick="bench">
        <div className="card-title">
          <h2>Players<span className="count">{game.available.length}</span></h2>
          {!finished && <div className="row">
            <button className="link" onClick={() => { select(''); show('manage') }}>Manage</button>
            <button className="btn small" onClick={() => { select(''); setTab('Bench'); addPlayer() }}>
              <UserRoundPlus />Add player
            </button>
          </div>}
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
              <Jersey design={squad} keeper={keeper && slot === 0} number={p.number} />
              <span><strong>{p.name}</strong><small>{preferredPosition(game.sport, p.position)}{!('teamId' in p) && ' · Guest'}</small></span>
              {live || finished ? <b className="clock">{timeKnown(game, p.id) ? timeText(seconds.get(p.id) ?? 0) : '–'}</b> :
                tab === 'Out' ? <UserRoundPlus /> : active === key ? <Check /> : <ArrowLeftRight />}
            </button>
          })}
          {!players.length && <div className="empty compact">
            <p>{!game.available.length ? 'Nobody available yet' : tab === 'Bench' ? 'No substitutes on the bench' :
              tab === 'Playing' ? 'No players picked yet' : 'Everyone is available'}</p>
            {!finished && !game.available.length && !!out.length &&
              <button className="btn small" onClick={() => show('manage')}>
                <UserRoundPlus />Choose players
              </button>}
          </div>}
        </div>
        {!finished && <div className="picker-help">
          {selected && !drag ? <div className="split">
            <strong>{selectedPlayer?.name ?? 'Empty position'} selected</strong>
            {selectedPlayer && isSlot(selected) && <button className="link" onClick={() => swap(selected, 'bench')}>To bench</button>}
            <button className="icon" onClick={() => select('')} aria-label="Clear selection"><X /></button>
          </div> : <p className="hint"><Hand />Drag players onto the {playingArea(game.sport)} or tap two players to swap.</p>}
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
    {!display && ghost}
    {dialog === 'copy' && <CopyLineup {...props} sources={sources} close={close} />}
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
