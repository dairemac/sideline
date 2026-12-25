import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Activity, ArrowLeftRight, CalendarDays, ChevronDown, Clock3, Download, Ellipsis,
  FileDown, Flag, MapPin, Pencil, Play, Plus, Printer, Share2, Star, Trash2, Trophy, Users,
} from 'lucide-react'
import { canShare, canShareFile, download, printSheet, shareSheet } from './browser.ts'
import { ResultForm } from './forms.tsx'
import { Lineup } from './Lineup.tsx'
import { correctResult, elapsed, finish, fixtures, scoreboard, scoreText, start, timeText } from './match.ts'
import { teamName } from './model.ts'
import type { Game } from './model.ts'
import { Plan } from './Plan.tsx'
import { forecast } from './rotations.ts'
import { sheetData, teamSheet } from './sheet.ts'
import { gameStart } from './sports.ts'
import { ClockControl, Review, Tracker } from './Tracker.tsx'
import { Confirm, Crest, dateLabel, errorMessage, Menu, Modal, PitchIcon } from './ui.tsx'
import type { MatchProps } from './ui.tsx'

function Share({ squad, game, close }: Pick<MatchProps, 'squad' | 'game'> & { close: () => void }) {
  const text = teamSheet(squad, game)
  const [feedback, set] = useState('')
  const [pdf, setPdf] = useState<File>()
  const [error, fail] = useState('')
  useEffect(() => {
    let active = true
    // Prepare the file before a tap so mobile share sheets still have user activation.
    import('./pdf.ts').then(({ teamSheetPdf }) => teamSheetPdf(sheetData(squad, game)))
      .then(file => { if (active) setPdf(file) })
      .catch(error => { if (active) fail(`Could not create PDF: ${errorMessage(error)}`) })
    return () => { active = false }
  }, [squad, game])
  async function share(content: string | File) {
    try {
      set(await shareSheet(content))
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      set(`Could not share: ${errorMessage(error)}. Download the sheet instead.`)
    }
  }
  return <Modal title="Team sheet" close={close}>
    <div className="stack">
      <p>Includes player names, not ratings or notes. Only share with authorised people.</p>
      {game.status === 'upcoming' && !!forecast(game, 0).invalid.size &&
        <p className="notice warning">Some planned changes conflict with the line-up. Review them before sharing.</p>}
      <pre className="sheet-preview">{text}</pre>
      {feedback && <p role="status">{feedback}</p>}
      {error ? <p role="alert">{error}</p> : <div className="row share-pdf">
        <button className="btn primary" disabled={!pdf} onClick={() => pdf && download(pdf.name, pdf)}>
          <FileDown />{pdf ? 'Download PDF' : 'Preparing PDF…'}
        </button>
        {pdf && canShareFile(pdf) && <button className="btn" onClick={() => share(pdf)}><Share2 />Share PDF</button>}
      </div>}
      <div className="row share-actions">
        <button className="btn" onClick={printSheet}><Printer />Print</button>
        <button className="btn" onClick={() => download('team-sheet.txt', text)}><Download />Save text</button>
        <button className="btn" onClick={() => share(text)}><Share2 />{canShare() ? 'Share text' : 'Copy text'}</button>
      </div>
    </div>
    {createPortal(<div className="print-sheet"><h1>Sideline</h1><pre>{text}</pre></div>, document.body)}
  </Modal>
}

type Tab = 'lineup' | 'plan' | 'tracker' | 'review'
type Dialog = 'start' | 'finish' | 'delete' | 'share' | 'result'

export function Matchday(props: MatchProps & {
  open: (game: Game) => void; remove: () => void; addPlayer: () => void; create: () => void
  now: number; editDetails: () => void
}) {
  const { squad, game, at, edit, remove, open, create, now } = props
  const live = game.status === 'live'
  const finished = game.status === 'finished'
  const [tab, setTab] = useState<Tab>(live ? 'tracker' : finished ? 'review' : 'lineup')
  useEffect(() => { window.scrollTo(0, 0) }, [tab])
  const [dialog, show] = useState<Dialog | null>(null)
  const close = () => show(null)
  const { us, them } = scoreboard(game)
  const starters = game.starting.filter(Boolean).length
  const due = live ? game.plan.filter(p => p.at <= at).length : 0
  const games = fixtures(squad.games).filter(g => g.id !== game.id)
  const begin = () => {
    edit(g => start(g, Date.now(), squad))
    setTab('tracker')
  }
  const plan = () => setTab('plan')
  return <>
    <section className={`match-heading${live && tab === 'tracker' ? ' tracking' : ''}`}>
      <div className="match-description">
        <h1>Matchday</h1>
        <h2><Crest kit={squad.kit} /><span>{teamName(squad, game.teamId)}</span>
          <em>vs</em><span>{game.opponent}</span><Crest kit={squad.kit === 'Maroon' ? 'Green' : 'Maroon'} away />
        </h2>
        <div className="meta">
          <span><CalendarDays />{dateLabel(game.date)} · {game.date.slice(11)}</span>
          {game.venue && <span><MapPin />{game.venue}</span>}
          <span><Users />{game.rules.size}-a-side</span>
          <span><Clock3 />{game.rules.periods} × {game.rules.minutes} min</span>
          <span className="pill">{game.sport} · {game.competition}</span>
        </div>
      </div>
      <div className="row match-actions">
        <Menu name="Game options" label={<Ellipsis />} className="btn square">
          <button onClick={props.editDetails}><Pencil />Edit game</button>
          {(!live && (!finished || game.rules.scoring || game.manualResult)) &&
            <button onClick={() => show('result')}><Trophy />{finished ? 'Edit result' : 'Enter result'}</button>}
          <button onClick={create}><Plus />New game</button>
          <button className="danger-text" onClick={() => show('delete')}><Trash2 />Delete game</button>
        </Menu>
        <button className="btn" aria-label="Share team sheet" onClick={() => show('share')}><Share2 /><span>Share</span></button>
        {live && tab !== 'tracker' && <ClockControl {...props} />}
        {live && <button className="btn" onClick={() => show('finish')}><Flag />Finish</button>}
        {!live && !finished && <button className="btn record-result" aria-label="Enter result and stats"
          onClick={() => show('result')}>Result &amp; stats</button>}
        {!live && !finished && <button className="btn primary" onClick={() => {
          if (starters !== game.rules.size || forecast(game, 0).invalid.size) show('start')
          else begin()
        }}><Play fill="currentColor" />Start game</button>}
        {finished && <span className="pill">Full time</span>}
      </div>
    </section>
    <div className="tabs match-tabs">
      <button aria-pressed={tab === 'lineup'} onClick={() => setTab('lineup')}><PitchIcon />Line-up</button>
      {!finished && <button aria-pressed={tab === 'plan'} onClick={plan}><ArrowLeftRight />Sub plan
        {!!game.plan.length && <span className="count">{game.plan.length}</span>}
      </button>}
      {finished ? <button aria-pressed={tab === 'review'} onClick={() => setTab('review')}><Star />Review</button> :
        <button aria-pressed={tab === 'tracker'} onClick={() => setTab('tracker')}><Activity />Match tracker</button>}
      <div className="match-switch">
        {live && tab !== 'tracker' && <button className="link" onClick={() => setTab('tracker')}>
          <span className="pill live">{timeText(at)} {game.rules.scoring && `${scoreText(us, game)} : ${scoreText(them, game)}`}</span>
        </button>}
        {(games.length > 0 || squad.teams.length > 1) && <Menu name="Switch game"
          label={<>Switch game<ChevronDown /></>} className="plain">
          {games.map(g => <button key={g.id} onClick={() => open(g)}>
            <span>{teamName(squad, g.teamId)} vs {g.opponent}
              <small>{g.status === 'live' ? `Live ${timeText(elapsed(g, now))}` : `${dateLabel(g.date)} · ${g.date.slice(11)}`}</small>
            </span>
          </button>)}
          <button onClick={create}><Plus /> New game</button>
        </Menu>}
      </div>
    </div>
    {due > 0 && tab !== 'tracker' && <button className="notice warning due-banner" aria-live="polite" onClick={() => setTab('tracker')}>
      <Clock3 />{due} {due === 1 ? 'substitution' : 'substitutions'} due · Review in match tracker
    </button>}
    {tab === 'lineup' && <Lineup key={`${game.sport}:${game.rules.size}`} {...props} plan={plan} />}
    {tab === 'plan' && <Plan {...props} />}
    {tab === 'tracker' && <Tracker {...props} />}
    {tab === 'review' && <Review {...props} editResult={() => show('result')} />}
    {dialog === 'share' && <Share game={game} squad={squad} close={close} />}
    {dialog === 'start' && <Confirm title="Start this game?" label="Start game" close={close} confirm={begin}>
      <p>You’ve picked {starters} of {game.rules.size} starters. You can still change the line-up after {gameStart(game.sport).toLowerCase()}.</p>
      {!!forecast(game, 0).invalid.size && <p className="notice warning">Some planned substitutions need attention.</p>}
    </Confirm>}
    {dialog === 'finish' && <Confirm title="Finish game?" label="Finish & rate" close={close} confirm={() => {
      edit(g => finish(g, Date.now(), squad))
      setTab('review')
    }}>
      <p>Save {game.rules.scoring ? `the result ${scoreText(us, game)} : ${scoreText(them, game)}` : 'this match'} and playing time.
        The match log will be locked.</p>
    </Confirm>}
    {dialog === 'result' && <ResultForm game={game} squad={squad} close={close} save={(scores, stats) => {
      edit(g => {
        if (stats) {
          g.manualResult = scores
          g.manualStats = stats
          if (!finished) finish(g, Date.now(), squad)
        } else correctResult(g, scores)
      })
      setTab('review')
      close()
    }} />}
    {dialog === 'delete' && <Confirm title="Delete game?" label="Delete game" close={close} danger confirm={remove}>
      <p>This removes the match against {game.opponent}, including all events and ratings. This cannot be undone.</p>
    </Confirm>}
  </>
}
