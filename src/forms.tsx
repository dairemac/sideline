import { useState } from 'react'
import { ChevronDown, Info } from 'lucide-react'
import { duration, newGame, resizeGame } from './match.ts'
import { kits, localDate, newSquad, sports, youthRules } from './model.ts'
import type { Game, Rules, Squad } from './model.ts'
import { Actions, Crest, Modal } from './ui.tsx'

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

export function SquadForm({ current, save, close }: {
  current?: Squad; save: (squad: Squad) => void; close: () => void
}) {
  const [kit, chooseKit] = useState<Squad['kit']>(current?.kit ?? kits[0])
  const [rules, setRules] = useState(current?.defaults ?? youthRules)
  return <Modal title={current ? 'Squad settings' : 'New squad'} close={close}>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      const form = new FormData(e.currentTarget)
      const name = read(form, 'name')
      const sport = sports.find(s => s === read(form, 'sport'))!
      const squad = current ? { ...current, name, sport, kit, defaults: rules } : newSquad(name, sport, kit, rules)
      if (current && current.teams.length === 1 && current.teams[0].name === current.name)
        squad.teams = [{ ...current.teams[0], name }]
      save(squad)
    }}>
      <label>Squad name<input name="name" required pattern=".*\S.*" maxLength={80} defaultValue={current?.name}
        placeholder="e.g. Oakfield U10" /></label>
      <div className="pair"><SportField value={current?.sport ?? sports[0]} />
        <label>Jersey colour<span className="row"><Crest kit={kit} />
          <select value={kit} onChange={e => chooseKit(kits[e.target.selectedIndex])}>
            {kits.map(colour => <option key={colour}>{colour}</option>)}
          </select>
        </span></label>
      </div>
      <h3>Defaults for new games</h3>
      <RulesFields rules={rules} set={setRules} />
      <p className="hint"><Info />Keep names short and avoid sensitive details. This squad stays in this browser.</p>
      <Actions close={close} label={current ? 'Save changes' : 'Create squad'} />
    </form>
  </Modal>
}

export function GameForm({ squad, game, close, save }: {
  squad: Squad; game?: Game; close: () => void; save: (games: Game[]) => void
}) {
  const [rules, setRules] = useState(game?.rules ?? squad.defaults)
  const [teamId, chooseTeam] = useState(game?.teamId ?? squad.teams[0].id)
  const selected = squad.teams.filter(t => teamId === 'all' || t.id === teamId)
  const date = game?.date ?? localDate(new Date())
  const shortened = game?.plan.filter(p => p.at >= rules.periods * rules.minutes * 60).length ?? 0
  return <Modal title={game ? 'Edit game' : 'New game'} close={close}>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      const form = new FormData(e.currentTarget)
      const details = {
        sport: sports.find(s => s === read(form, 'sport'))!,
        opponent: read(form, 'opponent'),
        venue: read(form, 'venue'),
        competition: read(form, 'competition'),
        date: `${read(form, 'date')}T${read(form, 'time')}`,
        rules,
      }
      if (game) {
        const next = { ...game, ...details, rules: game.rules }
        resizeGame(next, rules)
        next.plan = next.plan.filter(p => p.at < duration(next))
        save([next])
      } else {
        save(selected.map(team => newGame(squad, { ...details, teamId: team.id })))
      }
    }}>
      {!game && squad.teams.length > 1 && <label>Team<select value={teamId} onChange={e => chooseTeam(e.target.value)}>
        {squad.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        <option value="all">All teams (one game each)</option>
      </select></label>}
      <label>Opponent<input name="opponent" required pattern=".*\S.*" maxLength={80}
        defaultValue={game?.opponent} placeholder="Opposing team" /></label>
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
      <RulesFields rules={rules} set={setRules} />
      {selected.length > 1 && <p className="hint"><Info />Each team gets its own line-up and clock. Edit individual opponents afterwards.</p>}
      {!!shortened && <p className="notice warning">This removes {shortened} planned changes beyond the new finish time.</p>}
      <Actions close={close} label={game ? 'Save changes' : selected.length > 1 ? `Create ${selected.length} games` : 'Create game'} />
    </form>
  </Modal>
}
