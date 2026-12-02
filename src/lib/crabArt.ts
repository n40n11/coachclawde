const GRID = [
  '....C...C....',
  '....C...C....',
  '..CCCCCCCCC..',
  '.CCCCCCCCCCC.',
  'BBBBBBBBBBBBB',
  'SSSSSSSSSSSSS',
  'BBBBBBBBBBBBB',
  '.CCCECCCECCC.',
  '.CCCCCCCCCCC.',
  '.CCCCCCCCCCC.',
  '.D.D.D.D.D.D.',
  '.D.........D.',
]

export const CRAB_COLS = 13
export const CRAB_ROWS = GRID.length

export const CRAB_PALETTE: Record<string, string> = {
  C: '#d97756',
  D: '#bd5f38',
  E: '#2a1712',
  B: '#fbf7f0',
  S: '#d97756',
}

export interface CrabCell {
  x: number
  y: number
  fill: string
}

export function crabCells(): CrabCell[] {
  const cells: CrabCell[] = []
  GRID.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const fill = CRAB_PALETTE[row[x]]
      if (fill) cells.push({ x, y, fill })
    }
  })
  return cells
}
