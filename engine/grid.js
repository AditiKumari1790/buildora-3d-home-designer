/**
 * engine/grid.js
 *
 * REAL-WORLD RULES:
 *  - Plot capped at 100 x 100 ft
 *  - Wall thickness = 0.5 ft exterior walls on all sides
 *  - cellSize = 1 ft always (every grid cell = 1 ft x 1 ft)
 *  - cols / rows = net interior cells after boundary walls subtracted
 *  - frontSetback = parking / approach zone rows
 */

const MAX_PLOT = 100     // ft hard cap
const WALL     = 0.5     // ft exterior wall thickness

function calculateGrid(plotWidthRaw, plotHeightRaw) {
  const plotWidth  = Math.min(Math.max(plotWidthRaw,  30), MAX_PLOT)
  const plotHeight = Math.min(Math.max(plotHeightRaw, 30), MAX_PLOT)

  // 1 cell = 1 ft for full precision
  const cellSize = 1

  // Subtract outer walls: 2 x 0.5 ft = 1 ft per axis
  const cols = Math.max(8,  Math.floor(plotWidth  - 2 * WALL))
  const rows = Math.max(10, Math.floor(plotHeight - 2 * WALL))

  // FIX #18: Validate non-zero dimensions to prevent NaN in scorer
  if (cols <= 0 || rows <= 0) {
    throw new Error('Invalid grid dimensions: plot too small')
  }

  const frontSetback = Math.min(
    Math.max(2, Math.floor(rows * 0.13)),
    Math.floor(rows * 0.20)
  )

  return {
    cellSize,
    cols,
    rows,
    frontSetback,
    usableRows:    rows - frontSetback,
    wallThickness: WALL,
    plotWidth,
    plotHeight
  }
}

module.exports = calculateGrid