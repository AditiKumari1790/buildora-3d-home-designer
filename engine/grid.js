/**
 * engine/grid.js
 *
 * Converts real-world plot dimensions into a discrete cell grid.
 *
 * Design decisions:
 *   - Cell size is derived from the SHORTER axis so neither dimension
 *     ever gets fewer than TARGET_CELLS resolution.
 *   - frontSetback is exposed as a grid property so every module can
 *     read it without re-computing it.
 *   - usableRows = rows - frontSetback: the rows actually available
 *     for floor layout (parking lives in the setback).
 */

const TARGET_CELLS = 12

/**
 * @param {number} plotWidth
 * @param {number} plotHeight
 * @returns {Grid}
 */
function calculateGrid(plotWidth, plotHeight) {

  const cellSize = Math.floor(
    Math.min(plotWidth / TARGET_CELLS, plotHeight / TARGET_CELLS)
  )

  if (cellSize < 1) {
    throw new Error(
      `Plot dimensions ${plotWidth}×${plotHeight} are too small. ` +
      `Minimum plot size is ${TARGET_CELLS} units on the short axis.`
    )
  }

  const cols = Math.floor(plotWidth  / cellSize)
  const rows = Math.floor(plotHeight / cellSize)

  // Front setback: where parking/gate live on the ground floor.
  // Capped at 25% of total depth so it never eats the whole floor.
  const frontSetback = Math.min(
    Math.max(2, Math.floor(rows * 0.15)),
    Math.floor(rows * 0.25)
  )

  const usableRows = rows - frontSetback

  return { cellSize, cols, rows, frontSetback, usableRows }
}

module.exports = calculateGrid

/**
 * @typedef {Object} Grid
 * @property {number} cellSize      - Real units per cell
 * @property {number} cols          - Total grid columns
 * @property {number} rows          - Total grid rows
 * @property {number} frontSetback  - Rows reserved for parking/gate (ground only)
 * @property {number} usableRows    - rows - frontSetback
 */