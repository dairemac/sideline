import { youthRules } from './model.ts'
import type { Game, Kind, PlayerInfo, Rules, Sport } from './model.ts'

export function sportFamily(sport: Sport) {
  return sport === 'Soccer' || sport === 'Rugby' || sport === 'Basketball' ? sport : 'Gaelic'
}

export const hasKeeper = (sport: Sport) => sport !== 'Rugby' && sport !== 'Basketball'
export const playingArea = (sport: Sport) => sport === 'Basketball' ? 'court' : 'pitch'
export const gameStart = (sport: Sport) => sportFamily(sport) === 'Gaelic' ? 'Throw-in' :
  sport === 'Basketball' ? 'Tip-off' : 'Kick-off'

export function defaultRules(sport: Sport): Rules {
  const standard = { ...youthRules, goalValue: 1 }
  switch (sport) {
    case 'Soccer': return { ...standard, size: 11, minutes: 45 }
    case 'Rugby': return { ...standard, size: 15, minutes: 40 }
    case 'Basketball': return { ...standard, size: 5, periods: 4, minutes: 10 }
    default: return youthRules
  }
}

type Position = PlayerInfo['position']
const frontRow: Position[] = ['Prop', 'Hooker', 'Prop']
const halves: Position[] = ['Scrum-half', 'Fly-half']
const forwards: Position[] = [...frontRow, 'Lock', 'Lock', 'Flanker', 'Flanker', 'Number 8']
const backs: Position[] = [...halves, 'Wing', 'Centre', 'Centre', 'Wing', 'Full-back']
const rugby: Record<number, Position[]> = {
  7: [...frontRow, ...halves, 'Centre', 'Wing'],
  10: [...frontRow, 'Lock', 'Lock', ...halves, 'Centre', 'Wing', 'Full-back'],
  15: [...forwards, ...backs],
}
const basketball: Position[] = ['Point guard', 'Shooting guard', 'Small forward', 'Power forward', 'Centre']

export function rugbyUnit(position: Position) {
  if (position === 'Forward' || forwards.includes(position)) return 'Forward'
  if (position === 'Back' || backs.includes(position)) return 'Back'
}

export function positionsFor(sport: Sport): Position[] {
  switch (sport) {
    case 'Soccer': return ['Any position', 'Goalkeeper', 'Defender', 'Midfielder', 'Forward']
    case 'Rugby': return ['Any position', 'Forward', 'Back', ...new Set(rugby[15])]
    case 'Basketball': return ['Any position', ...basketball]
    default: return ['Any position', 'Goalkeeper', 'Back', 'Midfield', 'Forward']
  }
}

export function preferredPosition(sport: Sport, position: Position): Position {
  if (sport === 'Soccer' && position === 'Back') return 'Defender'
  if (sport === 'Soccer' && position === 'Midfield') return 'Midfielder'
  return positionsFor(sport).includes(position) ? position : 'Any position'
}

// These rows exclude the keeper. A sport without a keeper uses rows for the full side.
const formations: Record<number, number[][]> = {
  2: [[1, 1], [2]],
  3: [[1, 1, 1], [2, 1]],
  4: [[1, 2, 1], [2, 2]],
  5: [[2, 1, 2], [1, 2, 2]],
  6: [[2, 2, 2], [1, 2, 2, 1]],
  7: [[2, 3, 2], [2, 2, 2, 1]],
  8: [[3, 2, 3], [2, 2, 2, 2]],
  9: [[3, 3, 3], [2, 2, 3, 2]],
  10: [[2, 2, 2, 2, 2], [3, 2, 2, 3]],
  11: [[3, 3, 2, 3], [2, 2, 3, 2, 2], [3, 2, 3, 3]],
  12: [[2, 3, 2, 3, 2], [3, 3, 3, 3]],
  13: [[3, 3, 2, 3, 2], [2, 3, 2, 3, 3]],
  14: [[3, 3, 2, 3, 3], [3, 3, 3, 3, 2]],
  15: [[3, 3, 3, 3, 3]],
}
const specialLayouts: Partial<Record<Sport, Record<number, number[][]>>> = {
  Soccer: {
    5: [[1, 2, 1], [2, 2]], 7: [[2, 3, 1], [3, 2, 1], [2, 2, 2]],
    9: [[3, 3, 2], [3, 2, 3]], 11: [[4, 4, 2], [4, 3, 3], [4, 2, 3, 1], [3, 4, 3]],
  },
  Rugby: { 7: [[3, 2, 2]], 10: [[3, 2, 2, 3]], 15: [[3, 2, 3, 2, 4, 1]] },
  Basketball: { 3: [[2, 1], [1, 2]], 4: [[2, 2], [1, 2, 1]], 5: [[2, 2, 1], [1, 2, 2]] },
}

export function layouts(size: number, sport: Sport) {
  return specialLayouts[sport]?.[size] ?? formations[size - Number(hasKeeper(sport))]
}

function role(sport: Sport, size: number, index: number, row: number, last: number): Position {
  if (sport === 'Basketball') {
    if (size === 3) return basketball[index * 2]
    return basketball[index % basketball.length]
  }
  if (sport === 'Rugby') return rugby[size]?.[index] ?? (index < Math.ceil(size / 2) ? 'Forward' : 'Back')
  if (row === 0) return 'Goalkeeper'
  if (sport === 'Soccer') return row === last ? 'Forward' : row === 1 ? 'Defender' : 'Midfielder'
  if (row <= Math.floor(last / 2)) return 'Back'
  return last > 2 && row === Math.floor(last / 2) + 1 ? 'Midfield' : 'Forward'
}

export function slots(formation: number[], sport: Sport) {
  const rows = hasKeeper(sport) ? [1, ...formation] : formation
  const size = rows.reduce((a, b) => a + b)
  let index = 0
  return rows.flatMap((length, row) => Array.from({ length }, (_, column) => {
    const position = role(sport, size, index++, row, rows.length - 1)
    const step = length === 2 ? 34 : length === 4 ? 24 : 84 / length
    const depth = row / (rows.length - 1)
    return {
      position, columns: length, x: 50 + (column - (length - 1) / 2) * step,
      y: sport === 'Rugby' ? 12 + 77 * depth : sport === 'Basketball' && rows.length <= 4 ? 78 - 56 * depth : 89 - 77 * depth,
    }
  }))
}

export const statNames: Record<Kind, string> = {
  goal: 'Goal', point: 'Point', two: 'Two-pointer', wide: 'Wide', save: 'Save', tackle: 'Tackle',
  assist: 'Assist', shot: 'Shot', try: 'Try', conversion: 'Conversion', penalty: 'Penalty goal',
  drop: 'Drop goal', penaltyTry: 'Penalty try', turnover: 'Turnover', freeThrow: 'Free throw',
  three: 'Three-pointer', rebound: 'Rebound', steal: 'Steal', block: 'Block',
}
export const statLabel = (kind: Kind) => kind === 'try' ? 'Tries' : kind === 'penaltyTry' ? 'Penalty tries' : `${statNames[kind]}s`
export const statPoints: Partial<Record<Kind, number>> = {
  point: 1, two: 2, try: 5, conversion: 2, penalty: 3, drop: 3, penaltyTry: 7, freeThrow: 1, three: 3,
}

export function statTypes({ sport, rules }: Pick<Game, 'sport' | 'rules'>): Kind[] {
  switch (sport) {
    case 'Soccer': return rules.scoring ? ['goal', 'assist', 'shot', 'save', 'tackle'] : ['shot', 'save', 'tackle']
    case 'Rugby': return rules.scoring ? ['try', 'conversion', 'penalty', 'drop', 'penaltyTry', 'tackle', 'turnover'] :
      ['tackle', 'turnover']
    case 'Basketball': return rules.scoring ? ['freeThrow', 'two', 'three', 'rebound', 'assist', 'steal', 'block', 'turnover'] :
      ['rebound', 'assist', 'steal', 'block', 'turnover']
    default: return !rules.scoring ? ['save', 'tackle'] : rules.twoPointers ?
      ['goal', 'point', 'two', 'wide', 'save', 'tackle'] : ['goal', 'point', 'wide', 'save', 'tackle']
  }
}

export function scoreParts(game: Game) {
  const types = statTypes(game)
  return {
    goal: types.includes('goal'),
    point: types.some(kind => statPoints[kind] !== undefined),
    two: types.includes('two'),
  }
}

export function scoringLabel(sport: Sport, rules: Rules) {
  if (!rules.scoring) return 'No score'
  switch (sport) {
    case 'Soccer': return 'Goals'
    case 'Rugby': return 'Rugby union'
    case 'Basketball': return '1, 2 and 3 points'
    default: return `${rules.goalValue} per goal${rules.twoPointers ? ' + two-pointers' : ''}`
  }
}
