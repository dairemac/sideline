import { useEffect, useRef, useState } from 'react'
import {
  CalendarDays, ChartColumn, Check, ChevronDown, CircleCheck, Database, Download, HardDrive,
  House, Info, Plus, Settings, ShieldCheck, Trash2, Upload, Users,
} from 'lucide-react'
import { checkForUpdates, download, downloadStoredData, enableOffline, portable, watchUpdates } from './browser.ts'
import { demoWorkspace } from './demo.ts'
import { GameForm, SquadForm } from './forms.tsx'
import { Games, Stats } from './History.tsx'
import { Home } from './Home.tsx'
import logo from './icon.svg?inline'
import { elapsed } from './match.ts'
import { Matchday } from './Matchday.tsx'
import { localDate } from './model.ts'
import type { Edit, Game, Squad, Workspace } from './model.ts'
import { parseBackup } from './repository.ts'
import type { WorkspaceRepository } from './repository.ts'
import { PlayerForm, SquadPage } from './SquadPage.tsx'
import { Confirm, Crest, Empty, errorMessage, Menu, Modal, PitchIcon } from './ui.tsx'

type Dialog = 'new-squad' | 'edit-squad' | 'game' | 'player' | 'settings' | { gameId: string }

function backup(data: Workspace) {
  download(`sideline-${localDate(new Date()).slice(0, 10)}.json`, JSON.stringify(data), 'application/json')
}

function SettingsDialog({ data, squad, replace, ready, close, squadSettings, updateReady, canReload }: {
  data: Workspace; squad?: Squad; replace: (data: Workspace) => void; ready: boolean; close: () => void; squadSettings: () => void
  updateReady: boolean; canReload: boolean
}) {
  const [removing, remove] = useState(false)
  const [restore, confirm] = useState<Workspace | null>(null)
  const [error, fail] = useState('')
  const [checking, check] = useState(false)
  const [feedback, report] = useState('')
  const input = useRef<HTMLInputElement>(null)
  if (restore) return <Confirm title="Replace all local data?" label="Restore backup" danger close={close}
    confirm={() => replace(restore)}>
    <p>This file contains {restore.squads.length} squads and {restore.squads.reduce((n, s) => n + s.games.length, 0)} games.
      It will replace all current squads, games and ratings on this device.</p>
  </Confirm>
  if (removing && squad) return <Confirm title={`Delete ${squad.name}?`} label="Delete squad" danger close={close} confirm={() => {
    const squads = data.squads.filter(s => s.id !== squad.id)
    replace({ ...data, squads, squadId: squads[0]?.id ?? null })
  }}>
    <p>Delete every team, player, coach and game in this squad from this device? This cannot be undone.</p>
  </Confirm>
  return <Modal title="Settings & backups" close={close}>
    <div className="stack">
      {squad && <div>
        <button className="btn" onClick={squadSettings}><Settings />Squad settings</button>
        <small>Player names, jersey numbers, colours and game rules for {squad.name}</small>
      </div>}
      <h3 className="row"><ShieldCheck />Private to this browser</h3>
      <p>Data stays in this browser profile. Anyone with access to it can see the records. Use a locked device and avoid sensitive information.</p>
      <div className="notice">
        <strong>{portable ? 'Standalone offline file' : ready ? 'Ready for offline use' : 'Offline installation not confirmed'}</strong>
        <p>{portable ? 'Your records are not inside the HTML file. Download a backup before moving, renaming or replacing it.' :
          'To install, use Add to Home Screen in Safari or Install app in Chrome. Check offline access before a match.'}</p>
        {ready && <div className="row wrap">
          <button className="link" disabled={checking || updateReady} onClick={async () => {
            check(true)
            report('')
            try {
              if (!await checkForUpdates()) report('Sideline is up to date.')
            } catch (error) {
              report(`Could not check for updates: ${errorMessage(error)}`)
            } finally {
              check(false)
            }
          }}>{updateReady ? 'Update ready' : checking ? 'Checking…' : 'Check for updates'}</button>
          {updateReady && <button className="btn small" disabled={!canReload || checking}
            onClick={() => location.reload()}>Reload update</button>}
        </div>}
        {!updateReady && feedback && <p role="status">{feedback}</p>}
      </div>
      <h3 className="row"><Database />All squads</h3>
      <p>Clearing site data or using private browsing can erase records. Backups contain names, ratings and notes in plain text. Store them securely.</p>
      <div className="row wrap">
        <button className="btn primary" onClick={() => backup(data)}><Download />Download backup</button>
        <button className="btn" onClick={() => input.current?.click()}><Upload />Restore backup</button>
        <input hidden ref={input} type="file" accept=".json,application/json" aria-label="Choose backup"
          onChange={async e => {
            const file = e.target.files?.[0]
            if (!file) return
            e.target.value = ''
            try {
              confirm(parseBackup(await file.text()))
            } catch (error) {
              fail(errorMessage(error))
            }
          }} />
      </div>
      {error && <p role="alert">{error}</p>}
      {squad && <button className="link danger-text" onClick={() => remove(true)}><Trash2 />Delete {squad.name}</button>}
    </div>
  </Modal>
}

function useWorkspace(repository: WorkspaceRepository) {
  const [data, setData] = useState<Workspace>()
  const [error, fail] = useState('')
  const [saving, setSaving] = useState(false)
  const pending = useRef(Promise.resolve())
  const latest = useRef<Workspace | null>(null)

  useEffect(() => {
    let mounted = true
    repository.load().then(stored => {
      if (!mounted) return
      const workspace = stored ?? demoWorkspace()
      latest.current = workspace
      setData(workspace)
    }).catch(error => fail(errorMessage(error)))
    return () => { mounted = false }
  }, [repository])

  function replace(next: Workspace) {
    latest.current = next
    setData(next)
    setSaving(true)
    pending.current = pending.current.then(() => repository.save(next)).then(() => fail(''))
      .catch(error => fail(errorMessage(error)))
      .finally(() => { if (latest.current === next) setSaving(false) })
  }

  const edit: Edit<Workspace> = fn => {
    const next = structuredClone(latest.current!)
    fn(next)
    replace(next)
  }
  return { data, edit, replace, error, saving }
}

const nav = { Home: House, Matchday: PitchIcon, Games: CalendarDays, Squad: Users, Stats: ChartColumn }
const pages = ['Home', 'Matchday', 'Games', 'Squad', 'Stats'] as const
const views = [...pages, 'Results', 'Player stats', 'Custom stats'] as const
type Page = typeof views[number]
const fragment = (page: Page) => page.toLowerCase().replace(' ', '-')
const currentPage = () => views.find(view => fragment(view) === location.hash.slice(1)) ?? 'Home'

export function App({ repository }: { repository: WorkspaceRepository }) {
  const { data, edit, replace, error, saving } = useWorkspace(repository)
  const [page, setPage] = useState<Page>(currentPage)
  const [playerId, selectPlayer] = useState('')
  const [now, tick] = useState(Date.now)
  const [dialog, show] = useState<Dialog | null>(null)
  const [revision, resetView] = useState(0)
  const [ready, setReady] = useState(false)
  const [updateReady, setUpdateReady] = useState(false)
  const [offlineError, setOfflineError] = useState('')
  const running = data?.squads.some(s => s.games.some(g => g.status === 'live' && g.clock.since !== null))
  useEffect(() => { document.title = `${page} - Sideline` }, [page])
  useEffect(() => {
    function onChange() {
      setPage(currentPage())
      show(null)
      tick(Date.now())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  useEffect(() => {
    const stop = watchUpdates(() => setUpdateReady(true))
    enableOffline().then(setReady).catch(error => setOfflineError(errorMessage(error)))
    return stop
  }, [])
  useEffect(() => {
    if (!running) return
    const update = () => tick(Date.now())
    const timer = setInterval(update, 1000)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [running])
  if (!data) return <div className="loading">
    {error ? <>
      <h2>Couldn’t load Sideline</h2>
      <p role="alert">{error} Your stored data has not been replaced.</p>
      <button className="btn" onClick={downloadStoredData}>Download stored data</button>
    </> : <h2>Opening Sideline…</h2>}
  </div>

  const squad = data.squads.find(s => s.id === data.squadId)
  const game = squad?.games.find(g => g.id === squad.gameId)
  const editing = dialog && typeof dialog === 'object' ? squad?.games.find(g => g.id === dialog.gameId) : undefined
  const stats = page === 'Stats' || page === 'Player stats' || page === 'Custom stats'
  const section = stats ? 'Stats' : page === 'Results' ? 'Games' : page
  const editSquad: Edit<Squad> = fn => edit(w => fn(w.squads.find(s => s.id === squad!.id)!))
  const editGame: Edit<Game> = fn => editSquad(s => fn(s.games.find(g => g.id === game!.id)!))
  const close = () => show(null)
  const create = () => show('game')
  const editDetails = (target: Game) => show({ gameId: target.id })
  function navigate(next: Page) {
    close()
    if (page === next) window.scrollTo(0, 0)
    else location.hash = fragment(next)
  }
  function showPlayer(id: string) {
    selectPlayer(id)
    navigate('Player stats')
  }
  function open(g: Game) {
    editSquad(s => { s.gameId = g.id })
    navigate('Matchday')
  }
  const liveGames = squad?.games.filter(g => g.status === 'live') ?? []
  const unselected = liveGames.filter(g => page !== 'Matchday' || g.id !== game?.id)
  return <>
    <header className="topbar">
      <div className="container top-inner">
        <button className="brand" onClick={() => navigate('Home')} aria-label="Sideline home">
          <img src={logo} alt="" width="40" height="40" />Sideline
        </button>
        <nav aria-label="Main">
          {pages.map(name => {
            const Icon = nav[name]
            return <button key={name} aria-current={section === name ? 'page' : undefined}
              onClick={() => navigate(name)}><Icon />{name}</button>
          })}
        </nav>
        <div className="account">
          <button className="icon" title="Settings & backups" aria-label="Settings & backups" onClick={() => show('settings')}>
            <Settings />
          </button>
          <Menu name="Switch squad" className="squad-toggle" label={<>
            {squad && <Crest kit={squad.kit} />}<span>{squad?.name ?? 'Squads'}</span>
            {squad?.demo && <small>Demo</small>}<ChevronDown />
          </>}>
            <strong>Squads on this device</strong>
            {data.squads.map(s => <button key={s.id} onClick={() => {
              edit(w => { w.squadId = s.id })
              navigate('Home')
            }}>
              <Crest kit={s.kit} /><span>{s.name}<small>{s.sport}{s.demo ? ' · Demo' : ''}</small></span>
              {s.id === squad?.id && <Check />}
            </button>)}
            <button onClick={() => show('new-squad')}><Plus />New squad</button>
          </Menu>
        </div>
      </div>
    </header>
    <main className="container" aria-label={page}>
      {error && <div role="alert" className="notice warning split">
        <span>Changes not saved. {error}</span>
        <button className="btn small" onClick={() => backup(data)}>Download backup</button>
      </div>}
      {offlineError && <p className="notice warning">Offline setup failed: {offlineError}</p>}
      {updateReady && <div className="notice split" role="status">
        Sideline update ready. Reload when convenient.
        <button className="btn small" disabled={saving || !!error} onClick={() => location.reload()}>Reload update</button>
      </div>}
      {page !== 'Home' && !!unselected.length && <div className="other-games">
        {unselected.map(g => <button key={g.id} className="pill live" onClick={() => open(g)}>
          Live · {squad!.teams.find(t => t.id === g.teamId)?.name} vs {g.opponent}
          {g.plan.some(p => p.at <= elapsed(g, now)) && ' · Sub due'}
        </button>)}
      </div>}
      {squad ? <div key={`${squad.id}:${revision}`}>
        {page === 'Home' && <Home squad={squad} now={now} open={open} create={create} navigate={navigate}
          newSquad={() => show('new-squad')} />}
        {page === 'Matchday' && (game ?
          <Matchday key={game.id} squad={squad} game={game} edit={editGame} now={now} at={elapsed(game, now)}
            open={open} create={create} editDetails={() => editDetails(game)} addPlayer={() => show('player')} remove={() => {
              editSquad(s => {
                s.games = s.games.filter(g => g.id !== game.id)
                s.gameId = s.games.find(g => g.status !== 'finished')?.id ?? s.games[0]?.id ?? null
              })
              navigate('Games')
            }} /> :
          <><h1 className="page-heading">Matchday</h1><div className="card"><Empty icon={<CalendarDays />} title="Plan your first match">
            <p>Set the format, pick a team and plan substitutions.</p>
            <button className="btn primary" onClick={create}><Plus />New game</button>
          </Empty></div></>)}
        {page === 'Squad' && <SquadPage squad={squad} edit={editSquad} showPlayer={showPlayer} settings={() => show('edit-squad')} />}
        {section === 'Games' && <Games squad={squad} open={open} now={now} create={create} editDetails={editDetails}
          resultsTab={page === 'Results'} navigate={navigate} />}
        {stats && <Stats squad={squad} edit={editSquad} open={open} now={now} showPlayer={showPlayer}
          playerId={playerId} view={page} navigate={navigate} />}
      </div> : <>
        <h1 className="page-heading">{page}</h1>
        <div className="card"><Empty title="Set up Sideline" icon={<Users />}>
          <button className="btn primary" onClick={() => show('new-squad')}><Plus />New squad</button>
        </Empty></div>
      </>}
      <footer>
        {squad?.demo && <span><Info />Sample squad · <button className="link" onClick={() => show('new-squad')}>Create your own</button></span>}
        <button className="plain" onClick={() => show('settings')}>
          {ready ? <CircleCheck /> : <HardDrive />}
          {error ? 'Not saved' : saving ? 'Saving…' : portable ? 'Offline file · Backups' :
            ready ? 'On this device · Offline ready' : 'On this device only'}
        </button>
      </footer>
    </main>
    {dialog === 'player' && squad && game && game.status !== 'finished' &&
      <PlayerForm squad={squad} edit={editSquad} game={game} close={close} />}
    {dialog === 'settings' && <SettingsDialog data={data} ready={ready} squad={squad} close={close} squadSettings={() => show('edit-squad')}
      updateReady={updateReady} canReload={!saving && !error}
      replace={next => { replace(next); resetView(n => n + 1); navigate('Matchday') }} />}
    {(dialog === 'new-squad' || dialog === 'edit-squad') && <SquadForm current={dialog === 'edit-squad' ? squad : undefined}
      close={close} save={saved => {
        edit(w => {
          if (dialog === 'new-squad') w.squads.push(saved)
          else w.squads = w.squads.map(s => s.id === saved.id ? saved : s)
          w.squadId = saved.id
        })
        if (dialog === 'new-squad') navigate('Squad')
        else close()
      }} />}
    {(dialog === 'game' || editing) && squad && <GameForm squad={squad} game={editing} close={close} save={games => {
      if (editing) {
        editSquad(s => { s.games = s.games.map(g => g.id === editing.id ? games[0] : g) })
        close()
      } else {
        editSquad(s => { s.games.push(...games); s.gameId = games[0].id })
        navigate('Matchday')
      }
    }} />}
  </>
}
