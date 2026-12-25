import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { duration } from './match.ts'
import { manualStatsSchema, matchPlayer } from './model.ts'
import type { CustomStat, Game, ManualPlayer, ManualStats, Scores, Squad } from './model.ts'
import { statLabel } from './sports.ts'
import { manualKinds, manualProblem } from './stats.ts'

const emptyLine = (): ManualPlayer => ({ counts: {}, custom: [] })

export function useManualStats(game?: Game) {
  const [stats, set] = useState<ManualStats>(() => game?.manualStats ?? { team: emptyLine(), players: {} })
  const [error, fail] = useState('')
  function valid(game: Game, squad: Squad, scores: Scores) {
    const parsed = manualStatsSchema.safeParse(stats)
    const problem = parsed.success ? manualProblem(game, parsed.data, scores, squad.customStats) :
      'Check the numbers in the match stats.'
    fail(problem)
    return !problem
  }
  return { stats, set, error, valid }
}

function NumberField({ label, value, min = 0, max = 999, change }: {
  label: string; value?: number; min?: number; max?: number; change: (value?: number) => void
}) {
  return <label>{label}
    <input type="number" min={min} max={max} placeholder="–" value={value ?? ''}
      onChange={e => change(e.target.value === '' ? undefined : e.target.valueAsNumber)} />
  </label>
}

export function ManualFields({ game, squad, draft }: {
  game: Game; squad: Squad; draft: ReturnType<typeof useManualStats>
}) {
  const [id, choose] = useState('')
  const { stats, set, error } = draft
  const player = stats.players[id]
  const row = id ? player ?? emptyLine() : stats.team
  const starter = game.starting.includes(id)
  const hasData = Object.keys(row.counts).length > 0 || row.custom.length > 0 || player?.minutes !== undefined
  const custom = squad.customStats.filter(stat => !stat.archived && stat.perPlayer === !!id)
  function update(change: (line: ManualPlayer) => void) {
    const line = structuredClone(row)
    change(line)
    if (id) set({ ...stats, players: { ...stats.players, [id]: line } })
    else set({ ...stats, team: line })
  }
  function customField(stat: CustomStat, choice?: string) {
    const matches = (item: ManualPlayer['custom'][number]) => item.statId === stat.id
      && (choice === undefined || choice === item.value)
    const item = row.custom.find(matches)
    const range = stat.values.type === 'number' ? stat.values : null
    const label = range ? `${stat.name} (${range.min} to ${range.max})` : choice ? `${stat.name}: ${choice}` : stat.name
    return <NumberField key={`${stat.id}:${choice ?? ''}`} label={label}
      min={range?.min} max={range?.max} value={range ? typeof item?.value === 'number' ? item.value : undefined : item?.amount}
      change={value => update(line => {
        line.custom = line.custom.filter(entry => !matches(entry))
        if (value !== undefined)
          line.custom.push({ statId: stat.id, value: range ? value : choice ?? 1, amount: range ? 1 : value })
      })} />
  }
  return <>
    <details className="rules manual-fields">
      <summary>Player &amp; team stats<small>Optional</small><ChevronDown /></summary>
      <div className="stack">
        <label>Stats for<select value={id} onChange={e => {
          const invalid = e.currentTarget.closest('details')?.querySelector<HTMLInputElement>('input:invalid')
          if (invalid) invalid.reportValidity()
          else choose(e.target.value)
        }}>
          <option value="">Team only (no player)</option>
          {game.available.map(key => {
            const p = matchPlayer(squad, game, key)
            return <option key={key} value={key}>#{p.number} {p.name}
              {stats.players[key] ? ' · Recorded' : game.starting.includes(key) ? ' · Starter' : ''}</option>
          })}
        </select></label>
        <p>{id ? 'Adding a stat or minutes counts as an appearance. Leave unknown values blank.' :
          'Only enter extras not credited to a player. Choose each player above to enter their stats.'}</p>
        {!!id && !starter && <label className="check">
          <input type="checkbox" checked={!!player} disabled={hasData} onChange={e => {
            const players = { ...stats.players }
            if (e.target.checked) players[id] = emptyLine()
            else delete players[id]
            set({ ...stats, players })
          }} />Played in this game
        </label>}
        <div className="manual-grid" key={id}>
          {!!id && <NumberField label="Minutes played" max={duration(game) / 60} value={player?.minutes}
            change={minutes => update(line => { line.minutes = minutes })} />}
          {manualKinds(game, !!id).map(kind => <NumberField key={kind} value={row.counts[kind]}
            label={kind === 'point' && game.rules.twoPointers ? 'One-pointers' : statLabel(kind)}
            change={amount => update(line => {
              if (amount === undefined) delete line.counts[kind]
              else line.counts[kind] = amount
            })} />)}
        </div>
        {!!custom.length && <>
          <h3>Custom stats</h3>
          <div className="manual-grid">{custom.map(stat => stat.values.type === 'choice'
            ? stat.values.choices.map(choice => customField(stat, choice)) : customField(stat))}</div>
        </>}
        {game.rules.scoring && <small>Stats explain the result. They don’t add to the final score.</small>}
      </div>
    </details>
    {error && <p role="alert">{error}</p>}
  </>
}
