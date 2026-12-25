import { useState } from 'react'
import {
  Archive, ArchiveRestore, ChartColumn, Check, CircleUserRound, ClipboardPaste, Info, Pencil, Plus,
  Scale, Search, Settings2, Trash2, UserRound, Users,
} from 'lucide-react'
import {
  eligible, matchPool, newId, nextNumber, playerById, playerName, positions, rosterLabel, teamName, usedNumbers,
} from './model.ts'
import type { Coach, Edit, Game, Player, PlayerInfo, Squad, Team } from './model.ts'
import { addMatchPlayer, registerPlayers, setAvailable } from './match.ts'
import type { PlayerScope } from './match.ts'
import { hasKeeper, positionsFor, preferredPosition } from './sports.ts'
import { balance } from './stats.ts'
import { Actions, Confirm, Crest, Empty, ExpandButton, FullScreen, Jersey, Modal } from './ui.tsx'

type Props = { squad: Squad; edit: Edit<Squad> }
type PlayerProps = Props & { showPlayer: (id: string) => void }
type Editor<T> = Props & { current?: T; close: () => void }

function PlayerPlacement({ squad, game, scope, choose }: {
  squad: Squad; game: Game; scope: PlayerScope; choose: (scope: PlayerScope) => void
}) {
  const split = squad.teams.length > 1
  function option(value: PlayerScope, label: string, hint: string) {
    return <label className="check">
      <input type="radio" name="scope" aria-label={label} checked={scope === value} onChange={() => choose(value)} />
      <span>{label}<small>{hint}</small></span>
    </label>
  }
  return <fieldset className="placement">
    <legend>Where should this player be added?</legend>
    {option('game', 'This game only', 'Keep the guest in this match record, not on the squad list.')}
    {option('squad', 'Add to squad', split ? 'Keep on the full player list without assigning a team.' :
      'Keep on the player list and include in upcoming games.')}
    {split && option('team', `Add to ${teamName(squad, game.teamId)}`, 'Join the squad and this team’s upcoming games.')}
  </fieldset>
}

export function PlayerForm({ squad, edit, current, close, bulk, game }: Editor<Player> & { bulk?: boolean; game?: Game }) {
  const [error, setError] = useState('')
  const [archiving, archive] = useState(false)
  const [scope, choose] = useState<PlayerScope>('game')
  const [existingId, select] = useState('')
  const [numberInput, setNumber] = useState<string>()
  const others = game ? matchPool(squad, game).filter(p => !game.available.includes(p.id)) : []
  const existing = others.find(p => p.id === existingId)
  const roles = positionsFor(game?.sport ?? squad.sport)
  if (current && !roles.includes(current.position)) roles.push(current.position)
  const used = usedNumbers(squad, scope === 'game' ? game : undefined, current?.id)
  const suggested = nextNumber(used)
  const full = squad.fixedNumbers && !bulk && !existing && !current && suggested === null
  const split = squad.teams.length > 1
  if (current && archiving) return <Confirm title="Archive player?" label="Archive player" danger close={close}
    confirm={() => edit(s => {
      playerById(s, current.id).archived = true
      for (const game of s.games) {
        if (game.status === 'upcoming') setAvailable(game, game.available.filter(id => id !== current.id), s)
      }
    })}>
    <p>{playerName(squad, current)} will be removed from upcoming games and sub plans. Live games and past stats are kept.</p>
  </Confirm>
  return <Modal title={current ? 'Edit player' : bulk ? 'Add players' : 'Add player'} close={close}>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      if (game && existing) {
        edit(s => {
          const match = s.games.find(g => g.id === game.id)!
          setAvailable(match, [...match.available, existing.id], s)
        })
        close()
        return
      }
      const form = new FormData(e.currentTarget)
      const teamId = split ? String(form.get('team') ?? '') || null : squad.teams[0].id
      const names = String(form.get('name')).split('\n').map(n => n.trim()).filter(Boolean)
      if (!names.length || names.some(n => n.length > 80)) return setError('Enter names of 1 to 80 characters each.')
      const players: PlayerInfo[] = []
      const numbers = new Set(used)
      for (const name of names) {
        let number = current?.number ?? null
        if (squad.fixedNumbers) {
          number = bulk ? nextNumber(numbers) : Number(form.get('number'))
          if (!number) return setError('There are only 99 jersey numbers. Check open games or archive unused players.')
          if (numbers.has(number)) return setError(`Number ${number} is already taken. Choose a different number.`)
          numbers.add(number)
        } else if (number !== null && numbers.has(number)) number = null
        players.push({
          id: current?.id ?? newId(), name, number,
          position: positions.find(p => p === form.get('position')) ?? 'Any position',
        })
      }
      edit(s => {
        if (game) addMatchPlayer(s, game.id, players[0], scope)
        else if (current) Object.assign(playerById(s, current.id), players[0], { teamId, archived: false })
        else registerPlayers(s, players, teamId)
      })
      close()
    }}>
      {!!others.length && <label>Choose player<select value={existingId} onChange={e => { select(e.target.value); setError('') }}>
        <option value="">New player</option>
        {others.map(p => <option key={p.id} value={p.id}>{rosterLabel(squad, p)}</option>)}
      </select></label>}
      {existing ? <p>Add {playerName(squad, existing)} to this game’s bench without changing the regular player list.</p> :
        bulk ? <label>One name per line<textarea name="name" rows={7} placeholder={'Sam Kelly\nAlex Ryan'} required /></label> :
        <>
          <label>Player name<input name="name" maxLength={80} required defaultValue={current?.name} placeholder="First name or nickname" /></label>
          <div className={squad.fixedNumbers ? 'pair' : undefined}>
            {squad.fixedNumbers && <label>Jersey number<input name="number" type="number" required min={1} max={99}
              value={numberInput ?? current?.number ?? suggested ?? ''} onChange={e => { setNumber(e.target.value); setError('') }} /></label>}
            <label>Preferred position<select name="position" defaultValue={current?.position}>
              {roles.map(pos => <option key={pos}>{pos}</option>)}
            </select></label>
          </div>
        </>}
      {game && !existing && <PlayerPlacement squad={squad} game={game} scope={scope} choose={scope => { choose(scope); setError('') }} />}
      {!game && split && <label>Team<select name="team" defaultValue={current?.teamId ?? ''}>
        <option value="">Squad only</option>
        {squad.teams.map(t => <option value={t.id} key={t.id}>{t.name}</option>)}
      </select></label>}
      {current && !current.archived && <button type="button" className="link danger-text" onClick={() => archive(true)}>
        <Archive /> Archive player
      </button>}
      {!current && !game && <p className="hint"><Info />{bulk && squad.fixedNumbers && 'Jersey numbers are assigned automatically. '}
        {split ? 'Choose a team to include players in its upcoming games.' : 'New players join upcoming games.'} Use initials if you prefer.</p>}
      {error && <p role="alert">{error}</p>}
      {full && <p role="alert">All 99 jersey numbers are in use.</p>}
      <Actions close={close} disabled={full}
        label={game ? 'Add to bench' : current?.archived ? 'Restore player' : current ? 'Save player' : bulk ? 'Add players' : 'Add player'} />
    </form>
  </Modal>
}

function Players({ squad, edit, showPlayer }: PlayerProps) {
  const [query, search] = useState('')
  const [filter, setFilter] = useState('all')
  const [form, showForm] = useState<Player | 'new' | 'bulk' | null>(null)
  const split = squad.teams.length > 1
  const players = squad.players.filter(p =>
    (filter === 'archived' ? p.archived : !p.archived && (filter === 'all' || (p.teamId ?? 'unassigned') === filter))
    && `${p.name} ${rosterLabel(squad, p)}`.toLowerCase().includes(query.toLowerCase().trim()),
  )
  if (squad.fixedNumbers) players.sort((a, b) => (a.number ?? 0) - (b.number ?? 0))
  return <>
    <div className="split toolbar">
      <div className="row">
        <div className="search"><Search /><input type="search" aria-label="Find player" placeholder="Find player"
          value={query} onChange={e => search(e.target.value)} /></div>
        <select aria-label="Filter players" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">{split ? 'All players' : 'Active players'}</option>
          {split && <option value="unassigned">Squad only</option>}
          {split && squad.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          <option value="archived">Archived</option>
        </select>
      </div>
      <div className="row">
        <button className="btn" onClick={() => showForm('bulk')}><ClipboardPaste />Paste names</button>
        <button className="btn primary" onClick={() => showForm('new')}><Plus />Add player</button>
      </div>
    </div>
    <div className="card">
      {!players.length && <Empty icon={<Users />} title={squad.players.length ? 'No matching players' : 'Add your first players'}>
        <p>{squad.players.length ? 'Try another search or filter.' : 'Paste the squad list or add players one at a time.'}</p>
      </Empty>}
      {players.map(p => <div className="action-row" key={p.id}>
        <button className="list-row" onClick={() => showForm(p)}>
          <Jersey design={squad} number={squad.fixedNumbers ? p.number : null} />
          <strong>{playerName(squad, p)}</strong><span>{preferredPosition(squad.sport, p.position)}</span><span>{split && teamName(squad, p.teamId)}</span>
          {p.archived ? <ArchiveRestore /> : <Pencil />}
        </button>
        <button className="icon" title="Player stats" aria-label={`Stats for ${playerName(squad, p)}`} onClick={() => showPlayer(p.id)}>
          <ChartColumn />
        </button>
      </div>)}
    </div>
    {form && <PlayerForm squad={squad} edit={edit} close={() => showForm(null)}
      bulk={form === 'bulk'} current={typeof form === 'object' ? form : undefined} />}
  </>
}

function CoachForm({ squad, edit, current, close }: Editor<Coach>) {
  const [remove, setRemove] = useState(false)
  if (current && remove) return <Confirm title="Remove coach?" label="Remove coach" danger close={close}
    confirm={() => edit(s => {
      s.coaches = s.coaches.filter(c => c.id !== current.id)
      s.teams.forEach(t => { if (t.coachId === current.id) t.coachId = null })
    })}><p>Remove {current.name} from {squad.name} and any assigned teams?</p></Confirm>
  return <Modal title={current ? 'Edit coach' : 'Add coach'} close={close}>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      const data = new FormData(e.currentTarget)
      const coach = { id: current?.id ?? newId(), name: String(data.get('name')).trim(), role: String(data.get('role')).trim() }
      edit(s => {
        if (current) s.coaches = s.coaches.map(c => c.id === current.id ? coach : c)
        else s.coaches.push(coach)
      })
      close()
    }}>
      <label>Coach name<input name="name" maxLength={80} required pattern=".*\S.*" defaultValue={current?.name} /></label>
      <label>Role<input name="role" maxLength={80} required pattern=".*\S.*" defaultValue={current?.role ?? 'Coach'} /></label>
      {current && <button type="button" className="link danger-text" onClick={() => setRemove(true)}><Trash2 />Remove coach</button>}
      <Actions close={close} label={current ? 'Save coach' : 'Add coach'} />
    </form>
  </Modal>
}

function Coaches({ squad, edit }: Props) {
  const [form, showForm] = useState<Coach | 'new' | null>(null)
  return <>
    <div className="split toolbar">
      <p>Assign a lead coach in Teams. Coaches listed here don’t have logins.</p>
      <button className="btn primary" onClick={() => showForm('new')}><Plus />Add coach</button>
    </div>
    <div className="card">
      {!squad.coaches.length && <Empty title="No coaches yet" icon={<UserRound />} />}
      {squad.coaches.map(coach => <button key={coach.id} className="list-row" onClick={() => showForm(coach)}>
        <CircleUserRound /><strong>{coach.name}</strong><span>{coach.role}</span>
        <span>{squad.teams.filter(t => t.coachId === coach.id).map(t => t.name).join(', ')}</span>
        <Pencil />
      </button>)}
    </div>
    {form && <CoachForm squad={squad} edit={edit} current={form === 'new' ? undefined : form} close={() => showForm(null)} />}
  </>
}

function TeamForm({ squad, edit, current, close }: Editor<Team>) {
  const [remove, setRemove] = useState(false)
  const [error, setError] = useState('')
  const other = squad.teams.find(t => t.id !== current?.id)
  const canRemove = other && current && !squad.games.some(g => g.teamId === current.id)
  if (current && remove && other) return <Confirm title="Remove team?" label="Remove team" close={close} danger
    confirm={() => edit(s => {
      s.teams = s.teams.filter(t => t.id !== current.id)
      s.players.forEach(p => { if (p.teamId === current.id || s.teams.length === 1) p.teamId = other.id })
    })}><p>Remove {current.name} and move its players to {other.name}?</p></Confirm>
  return <Modal title={current ? 'Edit team' : 'New team'} close={close}>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      const data = new FormData(e.currentTarget)
      const name = String(data.get('name')).trim()
      if (squad.teams.some(t => t.id !== current?.id && t.name.toLowerCase() === name.toLowerCase()))
        return setError('Choose a different team name.')
      const team = { id: current?.id ?? newId(), name, coachId: String(data.get('coach')) || null }
      const selected = data.getAll('player')
      edit(s => {
        if (current) s.teams = s.teams.map(t => t.id === current.id ? team : t)
        else s.teams.push(team)
        for (const p of s.players) {
          if (selected.includes(p.id)) p.teamId = team.id
          else if (other && p.teamId === team.id && !p.archived) p.teamId = other.id
        }
      })
      close()
    }}>
      <label>Team name<input name="name" maxLength={80} required pattern=".*\S.*" defaultValue={current?.name}
        placeholder="e.g. Oakfield Blue" /></label>
      <label>Lead coach<select name="coach" defaultValue={current?.coachId ?? ''}>
        <option value="">Unassigned</option>
        {squad.coaches.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select></label>
      {other && !!squad.players.length && <>
        <p>Tick players to move to this team for new games.{current && ` Unticked members move to ${other.name}.`}</p>
        <div className="choice-list">{squad.players.filter(p => !p.archived).map(p =>
          <label className="check" key={p.id}>
            <input type="checkbox" name="player" value={p.id} defaultChecked={p.teamId === current?.id} />
            {rosterLabel(squad, p)}<small>{teamName(squad, p.teamId)}</small>
          </label>)}</div>
      </>}
      {canRemove && <button type="button" className="link danger-text" onClick={() => setRemove(true)}><Trash2 />Remove team</button>}
      {error && <p role="alert">{error}</p>}
      <Actions close={close} label={current ? 'Save team' : 'Create team'} />
    </form>
  </Modal>
}

function Teams({ squad, edit }: Props) {
  const [form, showForm] = useState<Team | 'new' | null>(null)
  const [preview, setPreview] = useState<Map<string, string> | null>(null)
  const [expanded, expand] = useState(false)
  const unassigned = squad.players.filter(p => !p.archived && p.teamId === null)
  const cards = <div className="team-grid">
    {squad.teams.map(t => {
      const players = preview ? squad.players.filter(p => preview.get(p.id) === t.id) : eligible(squad, t.id)
      return <section className="card pad" key={t.id}>
        <div className="split">
          <h2>{t.name} <span className="count">{players.length}</span></h2>
          {!expanded && !preview && <button className="icon" aria-label={`Edit ${t.name}`} onClick={() => showForm(t)}><Pencil /></button>}
        </div>
        <p className="row"><UserRound />{squad.coaches.find(c => c.id === t.coachId)?.name ?? 'No lead coach'}</p>
        <div className="chips">{players.map(p => <span key={p.id}>{rosterLabel(squad, p)}</span>)}</div>
        {!players.length && <p>{expanded ? 'No players' : 'Edit this team or balance teams to assign players.'}</p>}
      </section>
    })}
    {!preview && !!unassigned.length && <section className="card pad">
      <h2>Squad only <span className="count">{unassigned.length}</span></h2>
      <p>Available to pick for any team, but not automatically included in new games.</p>
      <div className="chips">{unassigned.map(p => <span key={p.id}>{rosterLabel(squad, p)}</span>)}</div>
    </section>}
  </div>
  return <>
    <div className="split toolbar">
      <p>{preview ? `Preview based on squad size${hasKeeper(squad.sport) ? ', goalkeepers' : ''} and past ratings. Existing games won’t change.` :
        'Your squad is the full player list. Only split it into teams if you field more than one side, such as Blue and Gold.'}</p>
      <div className="row wrap">
        <ExpandButton open={() => expand(true)} />
        {preview ? <>
          <button className="btn" onClick={() => setPreview(null)}>Cancel</button>
          <button className="btn primary" onClick={() => {
            edit(s => { for (const p of s.players) p.teamId = preview.get(p.id) ?? p.teamId })
            setPreview(null)
          }}><Check />Apply teams</button>
        </> : <>
          {squad.teams.length > 1 && !!squad.players.length &&
            <button className="btn" onClick={() => setPreview(balance(squad.players, squad.teams, squad.games, hasKeeper(squad.sport)))}>
              <Scale />Balance teams
            </button>}
          <button className="btn primary" onClick={() => showForm('new')}><Plus />New team</button>
        </>}
      </div>
    </div>
    {expanded ? <FullScreen title={`${squad.name} · ${preview ? 'Proposed teams' : 'Teams'}`} close={() => expand(false)}>
      {cards}
    </FullScreen> : cards}
    {form && <TeamForm squad={squad} edit={edit} current={form === 'new' ? undefined : form} close={() => showForm(null)} />}
  </>
}

export function SquadPage({ squad, edit, settings, showPlayer }: PlayerProps & { settings: () => void }) {
  const [tab, select] = useState('Players')
  const tabs = [
    ['Players', squad.players.filter(p => !p.archived).length],
    ['Teams', squad.teams.length],
    ['Coaches', squad.coaches.length],
  ] as const
  return <>
    <div className="split page-heading">
      <div className="row"><Crest kit={squad.kit} /><div><h1>Squad</h1><p>{squad.name} · {squad.sport}</p></div></div>
      <button className="btn" onClick={settings}><Settings2 />Squad settings</button>
    </div>
    <div className="tabs">{tabs.map(([name, count]) => <button key={name}
      aria-pressed={tab === name} onClick={() => select(name)}>{name}<span className="count">{count}</span></button>)}</div>
    {tab === 'Players' && <Players squad={squad} edit={edit} showPlayer={showPlayer} />}
    {tab === 'Teams' && <Teams squad={squad} edit={edit} />}
    {tab === 'Coaches' && <Coaches squad={squad} edit={edit} />}
  </>
}
