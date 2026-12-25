import { useState } from 'react'
import {
  Archive, ArchiveRestore, Check, CircleUserRound, ClipboardPaste, Info, Pencil, Plus,
  Scale, Search, Settings2, Trash2, UserRound, Users,
} from 'lucide-react'
import { eligible, newId, nextNumber, playerById, positions, teamName } from './model.ts'
import type { Coach, Edit, Player, Squad, Team } from './model.ts'
import { setAvailable } from './match.ts'
import { balance } from './stats.ts'
import { Actions, Confirm, Crest, Empty, Jersey, Modal } from './ui.tsx'

type Props = { squad: Squad; edit: Edit<Squad> }
type Editor<T> = Props & { current?: T; close: () => void }

function TeamField({ squad, teamId }: { squad: Squad; teamId?: string }) {
  return <label>Team<select name="team" defaultValue={teamId}>
    {squad.teams.map(t => <option value={t.id} key={t.id}>{t.name}</option>)}
  </select></label>
}

function includeNew(squad: Squad, players: Player[]) {
  squad.players.push(...players)
  for (const game of squad.games) {
    if (game.status === 'upcoming')
      game.available.push(...players.filter(p => p.teamId === game.teamId).map(p => p.id))
  }
}

function PlayerForm({ squad, edit, current, close, bulk }: Editor<Player> & { bulk: boolean }) {
  const [error, setError] = useState('')
  const [archiving, archive] = useState(false)
  if (current && archiving) return <Confirm title="Archive player?" label="Archive player" danger close={close}
    confirm={() => edit(s => {
      playerById(s, current.id).archived = true
      for (const game of s.games) {
        if (game.status === 'upcoming') setAvailable(game, game.available.filter(id => id !== current.id))
      }
    })}>
    <p>{current.name} will be removed from upcoming games and sub plans. Live games and past stats are kept.</p>
  </Confirm>
  return <Modal title={current ? 'Edit player' : bulk ? 'Add players' : 'Add player'} close={close}>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      const form = new FormData(e.currentTarget)
      const teamId = String(form.get('team'))
      const names = String(form.get('name')).split('\n').map(n => n.trim()).filter(Boolean)
      if (!names.length || names.some(n => n.length > 80)) return setError('Enter names of 1 to 80 characters each.')
      const players: Player[] = []
      for (const name of names) {
        const number = bulk ? nextNumber([...squad.players, ...players]) : Number(form.get('number'))
        if (!number) return setError('There are only 99 jersey numbers. Archive unused players first.')
        if (squad.players.some(p => p.id !== current?.id && !p.archived && p.number === number))
          return setError(`Number ${number} is already taken. Choose a different number.`)
        players.push({
          id: current?.id ?? newId(), name, number, teamId, archived: false,
          position: positions.find(p => p === form.get('position')) ?? 'Any position',
        })
      }
      edit(s => {
        if (current) Object.assign(playerById(s, current.id), players[0])
        else includeNew(s, players)
      })
      close()
    }}>
      {bulk ? <label>One name per line<textarea name="name" rows={7} placeholder={'Sam Kelly\nAlex Ryan'} required /></label> :
        <>
          <label>Player name<input name="name" maxLength={80} required defaultValue={current?.name} placeholder="First name or nickname" /></label>
          <div className="pair">
            <label>Jersey number<input name="number" type="number" required min={1} max={99}
              defaultValue={current?.number ?? nextNumber(squad.players) ?? ''} /></label>
            <label>Preferred position<select name="position" defaultValue={current?.position}>
              {positions.map(pos => <option key={pos}>{pos}</option>)}
            </select></label>
          </div>
        </>}
      <TeamField squad={squad} teamId={current?.teamId} />
      {current && !current.archived && <button type="button" className="link danger-text" onClick={() => archive(true)}>
        <Archive /> Archive player
      </button>}
      {!current && <p className="hint"><Info />{bulk && 'Jersey numbers are assigned automatically. '}
        New players join this team’s upcoming games. Use initials if you prefer.</p>}
      {error && <p role="alert">{error}</p>}
      <Actions close={close} label={current?.archived ? 'Restore player' : current ? 'Save player' : bulk ? 'Add players' : 'Add player'} />
    </form>
  </Modal>
}

function Players({ squad, edit }: Props) {
  const [query, search] = useState('')
  const [filter, setFilter] = useState('all')
  const [form, showForm] = useState<Player | 'new' | 'bulk' | null>(null)
  const players = squad.players.filter(p =>
    (filter === 'archived' ? p.archived : !p.archived && (filter === 'all' || p.teamId === filter))
    && `${p.name} ${p.number}`.toLowerCase().includes(query.toLowerCase().trim()),
  ).sort((a, b) => a.number - b.number)
  return <>
    <div className="split toolbar">
      <div className="row">
        <div className="search"><Search /><input type="search" aria-label="Find player" placeholder="Find player"
          value={query} onChange={e => search(e.target.value)} /></div>
        <select aria-label="Filter players" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">All teams</option>
          {squad.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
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
        <p>{squad.players.length ? 'Try another search or team.' : 'Paste the squad list or add players one at a time.'}</p>
      </Empty>}
      {players.map(p => <button className="list-row" key={p.id} onClick={() => showForm(p)}>
        <Jersey kit={squad.kit} number={p.number} />
        <strong>{p.name}</strong><span>{p.position}</span><span>{teamName(squad, p.teamId)}</span>
        {p.archived ? <ArchiveRestore /> : <Pencil />}
      </button>)}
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
      s.players.forEach(p => { if (p.teamId === current.id) p.teamId = other.id })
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
            {p.name}<small>{teamName(squad, p.teamId)}</small>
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
  return <>
    <div className="split toolbar">
      <p>{preview ? 'Preview based on squad size, goalkeepers and past ratings. Existing games won’t change.' :
        'One squad can field multiple teams. Each player belongs to one team by default.'}</p>
      <div className="row">
        {preview ? <>
          <button className="btn" onClick={() => setPreview(null)}>Cancel</button>
          <button className="btn primary" onClick={() => {
            edit(s => { for (const p of s.players) p.teamId = preview.get(p.id) ?? p.teamId })
            setPreview(null)
          }}><Check />Apply teams</button>
        </> : <>
          {squad.teams.length > 1 && !!squad.players.length &&
            <button className="btn" onClick={() => setPreview(balance(squad.players, squad.teams, squad.games))}>
              <Scale />Balance teams
            </button>}
          <button className="btn primary" onClick={() => showForm('new')}><Plus />New team</button>
        </>}
      </div>
    </div>
    <div className="team-grid">
      {squad.teams.map(t => {
        const players = preview ? squad.players.filter(p => preview.get(p.id) === t.id) : eligible(squad, t.id)
        return <section className="card pad" key={t.id}>
          <div className="split">
            <h2>{t.name} <span className="count">{players.length}</span></h2>
            {!preview && <button className="icon" aria-label={`Edit ${t.name}`} onClick={() => showForm(t)}><Pencil /></button>}
          </div>
          <p className="row"><UserRound />{squad.coaches.find(c => c.id === t.coachId)?.name ?? 'No lead coach'}</p>
          <div className="chips">{players.map(p => <span key={p.id}>{p.name}</span>)}</div>
          {!players.length && <p>Edit this team or balance teams to assign players.</p>}
        </section>
      })}
    </div>
    {form && <TeamForm squad={squad} edit={edit} current={form === 'new' ? undefined : form} close={() => showForm(null)} />}
  </>
}

export function SquadPage({ squad, edit, settings }: Props & { settings: () => void }) {
  const [tab, select] = useState('Players')
  const tabs = [
    ['Players', squad.players.filter(p => !p.archived).length],
    ['Teams', squad.teams.length],
    ['Coaches', squad.coaches.length],
  ] as const
  return <>
    <div className="split page-heading">
      <div className="row"><Crest kit={squad.kit} /><div><h1>{squad.name}</h1><p>{squad.sport}</p></div></div>
      <button className="btn" onClick={settings}><Settings2 />Squad settings</button>
    </div>
    <div className="tabs">{tabs.map(([name, count]) => <button key={name}
      aria-pressed={tab === name} onClick={() => select(name)}>{name}<span className="count">{count}</span></button>)}</div>
    {tab === 'Players' && <Players squad={squad} edit={edit} />}
    {tab === 'Teams' && <Teams squad={squad} edit={edit} />}
    {tab === 'Coaches' && <Coaches squad={squad} edit={edit} />}
  </>
}
