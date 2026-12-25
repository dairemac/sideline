import { useState } from 'react'
import { ChevronDown, Info } from 'lucide-react'
import {
  correctResult, duration, emptyScore, newGame, points, recordedScores, resizeGame, scoreboard, scoreText,
} from './match.ts'
import {
  enableFixedNumbers, fullName, hoopDirections, kits, localDate, maxHoops, nameFormats, newSquad,
  playerName, sports, teamName, youthRules,
} from './model.ts'
import type { Game, Rules, Scores, Squad } from './model.ts'
import { Actions, Jersey, Modal } from './ui.tsx'

function SportField({ value }: { value: Squad['sport'] }) {
  return <label>Sport<select name="sport" defaultValue={value}>
    {sports.map(s => <option key={s}>{s}</option>)}
  </select></label>
}

function RulesFields({ rules, set }: { rules: Rules; set: (value: Rules) => void }) {
  return <>
    <div className="trio">
      <label>Players a side<select value={rules.size} onChange={e => set({ ...rules, size: Number(e.target.value) })}>
        {Array.from({ length: 13 }, (_, i) => <option key={i}>{i + 3}</option>)}
      </select></label>
      <label>Periods<select value={rules.periods} onChange={e => set({ ...rules, periods: Number(e.target.value) })}>
        {[1, 2, 3, 4, 5, 6].map(n => <option key={n}>{n}</option>)}
      </select></label>
      <label>Min / period<input type="number" min="1" max="60" required value={rules.minutes || ''}
        onChange={e => set({ ...rules, minutes: Number(e.target.value) })} /></label>
    </div>
    <details className="rules">
      <summary>Scoring rules <small>{!rules.scoring ? 'No score' :
        `${rules.goalValue} per goal${rules.twoPointers ? ' + two-pointers' : ''}`}</small><ChevronDown /></summary>
      <label className="check"><input type="checkbox" checked={rules.scoring}
        onChange={e => set({ ...rules, scoring: e.target.checked })} />Keep score</label>
      {rules.scoring && <>
        <label>Points per goal<select value={rules.goalValue}
          onChange={e => set({ ...rules, goalValue: Number(e.target.value) })}>
          {[1, 2, 3, 4, 5].map(n => <option key={n}>{n}</option>)}
        </select></label>
        <label className="check"><input type="checkbox" checked={rules.twoPointers}
          onChange={e => set({ ...rules, twoPointers: e.target.checked })} />Allow two-pointers</label>
      </>}
    </details>
  </>
}

function read(form: FormData, key: string) {
  return String(form.get(key) ?? '').trim()
}

function readScores(form: FormData): Scores {
  const score = (side: string) => ({
    ...emptyScore(), goal: Number(form.get(`${side}-goal`)), point: Number(form.get(`${side}-point`)),
  })
  return { us: score('us'), them: score('them') }
}

function ScoreFields({ game, squad }: { game: Game; squad: Squad }) {
  const [restore, setRestore] = useState(false)
  const recorded = recordedScores(game)
  const scores = restore ? recorded : scoreboard(game)
  return <>
    {game.status === 'finished' && !game.manualResult && <p className="hint"><Info />
      The log shows {scoreText(recorded.us)} : {scoreText(recorded.them)}. Changing the final score keeps the log and player stats intact.
    </p>}
    {game.scoreCorrection && !restore &&
      <button className="link" type="button" onClick={() => setRestore(true)}>Use logged score</button>}
    {game.rules.twoPointers && <p>Include two-pointers in the points total.</p>}
    {(['us', 'them'] as const).map(side => <fieldset key={`${side}-${restore}`}>
      <legend>{side === 'us' ? teamName(squad, game.teamId) : game.opponent}</legend>
      <div className="pair">
        <label>Goals<input name={`${side}-goal`} type="number" required min={0} max={999} defaultValue={scores[side].goal} /></label>
        <label>Points<input name={`${side}-point`} type="number" required min={0} max={999} defaultValue={points(scores[side])} /></label>
      </div>
    </fieldset>)}
  </>
}

export function ResultForm({ game, squad, save, close }: {
  game: Game; squad: Squad; save: (result: Scores) => void; close: () => void
}) {
  return <Modal title={game.status === 'finished' ? 'Edit result' : 'Enter result'} close={close}>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      save(game.rules.scoring ? readScores(new FormData(e.currentTarget)) : { us: emptyScore(), them: emptyScore() })
    }}>
      {game.status === 'upcoming' &&
        <p>Finish without the live tracker. Starters count as appearances but no minutes are assumed.</p>}
      {game.rules.scoring && <ScoreFields game={game} squad={squad} />}
      <Actions close={close} label="Save result" />
    </form>
  </Modal>
}

export function SquadForm({ current, save, close }: {
  current?: Squad; save: (squad: Squad) => void; close: () => void
}) {
  const [kit, chooseKit] = useState<Squad['kit']>(current?.kit ?? kits[0])
  const [direction, orient] = useState(current?.hoops?.direction)
  const [count, setCount] = useState(current?.hoops?.count ?? 3)
  const [colour, chooseColour] = useState<Squad['kit']>(current?.hoops?.colour ?? (kit === 'White' ? 'Royal blue' : 'White'))
  const hoops = direction ? { direction, count, colour } : null
  const [rules, setRules] = useState(current?.defaults ?? youthRules)
  const [fixed, setFixed] = useState(current?.fixedNumbers ?? false)
  const [nameFormat, setFormat] = useState<Squad['nameFormat']>(current?.nameFormat ?? fullName)
  const [error, fail] = useState('')
  return <Modal title={current ? 'Squad settings' : 'New squad'} close={close}>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      const form = new FormData(e.currentTarget)
      const name = read(form, 'name')
      const sport = sports.find(s => s === read(form, 'sport'))!
      const squad = current ? { ...structuredClone(current), name, sport, kit, hoops, defaults: rules } :
        newSquad(name, sport, kit, rules, hoops)
      if (current && current.teams.length === 1 && current.teams[0].name === current.name)
        squad.teams = [{ ...current.teams[0], name }]
      squad.nameFormat = nameFormat
      if (!fixed) squad.fixedNumbers = false
      else if (!enableFixedNumbers(squad)) return fail('Not enough free numbers from 1 to 99. Check active players and guests, or leave fixed numbers off.')
      save(squad)
    }}>
      <div className="pair squad-basics">
        <label>Squad name<input name="name" required pattern=".*\S.*" maxLength={80} defaultValue={current?.name}
          placeholder="e.g. Oakfield U10" /></label>
        <SportField value={current?.sport ?? sports[0]} />
      </div>
      <div className="jersey-editor">
        <Jersey design={{ kit, hoops }} number={12} />
        <div className="stack">
          <label>Jersey colour<select value={kit} onChange={e => {
            const next = kits[e.target.selectedIndex]
            if (next === colour) chooseColour(kit)
            chooseKit(next)
          }}>
            {kits.map(k => <option key={k}>{k}</option>)}
          </select></label>
          <label>Jersey style<select value={direction ?? ''} onChange={e => orient(hoopDirections.find(d => d === e.target.value))}>
            <option value="">Plain</option>
            {hoopDirections.map(d => <option key={d} value={d}>{d} hoops</option>)}
          </select></label>
        </div>
        {hoops && <div className="pair">
          <label>Hoop colour<select value={colour} onChange={e => chooseColour(kits[e.target.selectedIndex])}>
            {kits.map(k => <option key={k} disabled={k === kit}>{k}</option>)}
          </select></label>
          <label>Number of hoops<select value={count} onChange={e => setCount(Number(e.target.value))}>
            {Array.from({ length: maxHoops }, (_, i) => <option key={i}>{i + 1}</option>)}
          </select></label>
        </div>}
      </div>
      <fieldset className="player-options">
        <legend>Players</legend>
        <label>Player name display<select value={nameFormat} onChange={e => setFormat(nameFormats[e.target.selectedIndex])}>
          {nameFormats.map(format => <option key={format}>{format}</option>)}
        </select></label>
        <small>Example: {playerName({ nameFormat }, { name: 'Aoife Murphy' })} · Also used on shared sheets.</small>
        <label className="check"><input type="checkbox" checked={fixed}
          onChange={e => { setFixed(e.target.checked); fail('') }} />Fixed jersey numbers</label>
        <small>{fixed ? 'Keep one number per player. Edit numbers in Squad → Players.' :
          'Number starters by position, then subs. Numbers stay with players after throw-in.'}</small>
      </fieldset>
      <h3>Defaults for new games</h3>
      <RulesFields rules={rules} set={setRules} />
      <p className="hint"><Info />Keep names short and avoid sensitive details. This squad stays in this browser.</p>
      {error && <p role="alert">{error}</p>}
      <Actions close={close} label={current ? 'Save changes' : 'Create squad'} />
    </form>
  </Modal>
}

export function GameForm({ squad, game, close, save }: {
  squad: Squad; game?: Game; close: () => void; save: (games: Game[]) => void
}) {
  const [rules, setRules] = useState(game?.rules ?? squad.defaults)
  const [teamId, chooseTeam] = useState(game?.teamId ?? squad.teams[0].id)
  const [opponent, setOpponent] = useState(game?.opponent ?? '')
  const selected = squad.teams.filter(t => teamId === 'all' || t.id === teamId)
  const date = game?.date ?? localDate(new Date())
  const shortened = game?.plan.filter(p => p.at >= rules.periods * rules.minutes * 60).length ?? 0
  const editingScore = game?.status === 'finished' && game.rules.scoring
  return <Modal title={game ? 'Edit game' : 'New game'} close={close}>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      const form = new FormData(e.currentTarget)
      const details = {
        sport: sports.find(s => s === read(form, 'sport'))!,
        opponent: opponent.trim(),
        venue: read(form, 'venue'),
        competition: read(form, 'competition'),
        date: `${read(form, 'date')}T${read(form, 'time')}`,
      }
      if (game) {
        const next = { ...game, ...details, teamId }
        if (game.status === 'upcoming') {
          resizeGame(next, rules)
          next.plan = next.plan.filter(p => p.at < duration(next))
        }
        if (editingScore) correctResult(next, readScores(form))
        save([next])
      } else {
        save(selected.map(team => newGame(squad, { ...details, rules, teamId: team.id })))
      }
    }}>
      {squad.teams.length > 1 && <label>Team<select value={teamId} onChange={e => chooseTeam(e.target.value)}>
        {squad.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        {!game && <option value="all">All teams (one game each)</option>}
      </select></label>}
      {game && game.teamId !== teamId && <p className="hint"><Info />The players and line-up stay with this game.</p>}
      <label>Opponent<input name="opponent" required pattern=".*\S.*" maxLength={80}
        value={opponent} onChange={e => setOpponent(e.target.value)} placeholder="Opposing team" /></label>
      <div className="pair">
        <label>Date<input name="date" type="date" required min="1900-01-01" max="9999-12-31" defaultValue={date.slice(0, 10)} /></label>
        <label>Throw-in<input name="time" type="time" required defaultValue={game ? date.slice(11) : '10:30'} /></label>
      </div>
      <label>Venue<input name="venue" maxLength={80} defaultValue={game?.venue} placeholder="Pitch or club (optional)" /></label>
      <div className="pair">
        <SportField value={game?.sport ?? squad.sport} />
        <label>Competition<input name="competition" required pattern=".*\S.*" maxLength={80} list="competitions"
          defaultValue={game?.competition ?? 'Go Games'} /></label>
        <datalist id="competitions">{['Go Games', 'Blitz', 'Friendly', 'League', 'Championship'].map(n =>
          <option key={n}>{n}</option>)}</datalist>
      </div>
      {!game || game.status === 'upcoming' ? <RulesFields rules={rules} set={setRules} /> :
        <p className="hint"><Info />Format and scoring rules are fixed after throw-in to preserve playing time and the match log.</p>}
      {editingScore && <>
        <h3>Final score</h3>
        <ScoreFields game={{ ...game, teamId, opponent }} squad={squad} />
      </>}
      {selected.length > 1 && <p className="hint"><Info />Each team gets its own line-up and clock. Edit individual opponents afterwards.</p>}
      {!!shortened && <p className="notice warning">This removes {shortened} planned changes beyond the new finish time.</p>}
      <Actions close={close} label={game ? 'Save changes' : selected.length > 1 ? `Create ${selected.length} games` : 'Create game'} />
    </form>
  </Modal>
}
