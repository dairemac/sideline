import { useState } from 'react'
import { Archive, ArchiveRestore, ChartColumn, Info, Pencil, Plus } from 'lucide-react'
import { customStatSchema, newId } from './model.ts'
import type { CustomEntry, CustomStat, Edit, Game, Squad } from './model.ts'
import { customTotals, validStatValue } from './stats.ts'
import { Actions, Empty, Modal } from './ui.tsx'

type Props = { squad: Squad; edit: Edit<Squad> }

function StatForm({ squad, edit, current, close }: Props & { current?: CustomStat; close: () => void }) {
  const [type, choose] = useState<string>(current?.values.type ?? 'count')
  const [error, fail] = useState('')
  const entries = current ? squad.games.flatMap(g => g.events)
    .filter((e): e is CustomEntry => e.type === 'custom' && e.statId === current.id) : []
  const used = entries.length > 0
  return <Modal title={current ? 'Edit stat' : 'New stat'} close={close}>
    <form className="stack" onSubmit={e => {
      e.preventDefault()
      const data = new FormData(e.currentTarget)
      const values = type === 'choice' ?
        { type, choices: String(data.get('choices')).split(/[,\n]/).map(v => v.trim()).filter(Boolean) } :
        type === 'number' ? { type, min: Number(data.get('min')), max: Number(data.get('max')) } : { type }
      const parsed = customStatSchema.safeParse({
        id: current?.id ?? newId(), name: data.get('name'), archived: current?.archived ?? false,
        perPlayer: used ? current?.perPlayer : data.get('scope') === 'player', values,
      })
      if (!parsed.success) return fail(parsed.error.issues[0].message)
      const stat = parsed.data
      if (squad.customStats.some(s => s.id !== stat.id && s.name.toLowerCase() === stat.name.toLowerCase()))
        return fail('Choose a different stat name. Check archived stats too.')
      if (entries.some(entry => !validStatValue(stat, entry.value)))
        return fail('Keep all previously recorded values valid. To change the scale, archive this stat and create another.')
      edit(s => {
        if (current) s.customStats = s.customStats.map(item => item.id === stat.id ? stat : item)
        else s.customStats.push(stat)
      })
      close()
    }}>
      <label>Stat name<input name="name" maxLength={80} required pattern=".*\S.*" defaultValue={current?.name}
        placeholder="e.g. Kick-out, Block, First touch" /></label>
      <label>Record for<select name="scope" disabled={used} defaultValue={current?.perPlayer === false ? 'team' : 'player'}>
        <option value="player">Player (required)</option>
        <option value="team">Team only (no player)</option>
      </select></label>
      <label>Valid values<select value={type} disabled={used} onChange={e => choose(e.target.value)}>
        <option value="count">Tally (+1 per entry)</option>
        <option value="choice">Choose from a list</option>
        <option value="number">Whole number in a range</option>
      </select></label>
      {type === 'choice' && <label>Allowed choices<textarea name="choices" required rows={4}
        placeholder="Won, Lost, Contested" defaultValue={current?.values.type === 'choice' ? current.values.choices.join('\n') : ''} />
        <small>One per line or separated by commas. Up to 80 characters each.</small>
      </label>}
      {type === 'number' && <div className="pair">
        <label>Minimum<input type="number" name="min" required defaultValue={current?.values.type === 'number' ? current.values.min : 1} /></label>
        <label>Maximum<input type="number" name="max" required defaultValue={current?.values.type === 'number' ? current.values.max : 5} /></label>
      </div>}
      <p className="hint"><Info />{used ? 'This stat is in use. You can rename it or adjust the choices and range without invalidating earlier entries.' :
        'For this squad only. Custom stats never change the match score or appear on team sheets.'}</p>
      {error && <p role="alert">{error}</p>}
      <Actions close={close} label={current ? 'Save changes' : 'Create stat'} />
    </form>
  </Modal>
}

export function CustomStats({ squad, edit }: Props) {
  const [form, show] = useState<CustomStat | 'new' | null>(null)
  return <>
    <div className="split toolbar">
      <p>Record these in the live tracker. Archiving hides a stat from future entry but keeps its history.</p>
      <button className="btn primary" onClick={() => show('new')}><Plus />New stat</button>
    </div>
    <div className="card">
      {!squad.customStats.length && <Empty icon={<ChartColumn />} title="Track what matters to your squad">
        <p>Try counting blocks by player or tracking kick-outs as won or lost for the whole team.</p>
      </Empty>}
      {squad.customStats.map(stat => {
        const { values } = stat
        const action = stat.archived ? 'Restore' : 'Archive'
        return <div className="split stat-row" key={stat.id}>
          <div>
            <strong>{stat.name}</strong> {stat.archived && <span className="pill">Archived</span>}
            <p>{stat.perPlayer ? 'Player' : 'Team only'} · {values.type === 'count' ? 'Tally' :
              values.type === 'choice' ? values.choices.join(' / ') : `${values.min} to ${values.max}`}</p>
          </div>
          <div className="row">
            <button className="icon" aria-label={`Edit ${stat.name}`} title="Edit stat" onClick={() => show(stat)}><Pencil /></button>
            <button className="icon" aria-label={`${action} ${stat.name}`} title={action} onClick={() => edit(s => {
              s.customStats.find(item => item.id === stat.id)!.archived = !stat.archived
            })}>{stat.archived ? <ArchiveRestore /> : <Archive />}</button>
          </div>
        </div>
      })}
    </div>
    {form && <StatForm squad={squad} edit={edit} current={form === 'new' ? undefined : form} close={() => show(null)} />}
  </>
}

export function CustomSummary({ squad, games, playerId }: { squad: Squad; games: Game[]; playerId?: string }) {
  const totals = customTotals(games, playerId)
  if (!totals.size) return null
  return <section className="card custom-summary">
    <div className="card-title"><h2>Custom stats</h2></div>
    {squad.customStats.map(stat => {
      const row = totals.get(stat.id)
      if (!row) return null
      return <div className="split stat-row" key={stat.id}>
        <div><strong>{stat.name}</strong>{!playerId && <p>{stat.perPlayer ? 'All players' : 'Team only'}</p>}</div>
        <div className="row wrap">
          {stat.values.type === 'choice' ? stat.values.choices.map(choice =>
            <span className="pill" key={choice}>{choice} {row.choices.get(choice) ?? 0}</span>) :
            stat.values.type === 'number' ? <>
              <strong>Total {row.sum}</strong><span>Avg {(row.sum / row.count).toFixed(1)}</span>
            </> : <strong>{row.count}</strong>}
          {stat.values.type !== 'count' && <small>{row.count} {row.count === 1 ? 'entry' : 'entries'}</small>}
        </div>
      </div>
    })}
  </section>
}
