/**
 * index.js — Layout Engine public API
 *
 * Exports:
 *   generateHouseLayout(input)  →  House
 *   scoreLayout(house)          →  number [0–200]
 *   optimizeLayout(input)       →  Array<Result> top 3 distinct layouts
 */

const calculateGrid  = require('./engine/grid')
const generateFloor  = require('./engine/floorGenerator')
const scoreLayout    = require('./engine/scorer')

// ─────────────────────────────────────────────────────────────────────────────
// generateHouseLayout
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Generates a single house layout from the given input.
 *
 * @param {HouseInput} input
 * @returns {House}
 */
function generateHouseLayout(input) {

  input = JSON.parse(JSON.stringify(input))

  if (typeof input.plotWidth  !== 'number' || input.plotWidth  <= 0) throw new Error('plotWidth must be a positive number')
  if (typeof input.plotHeight !== 'number' || input.plotHeight <= 0) throw new Error('plotHeight must be a positive number')
  if (!Array.isArray(input.floors) || input.floors.length === 0)     throw new Error('floors must be a non-empty array')

  input.stairPosition = input.stairPosition || 'right'
  input.openSides = { front: false, left: false, right: false, back: false, ...(input.openSides || {}) }

  const grid   = calculateGrid(input.plotWidth, input.plotHeight)
  const floors = []
  let   prev   = null

  for (const floorData of input.floors) {
    if (!floorData.name)  throw new Error('Every floor must have a name')
    if (!floorData.rooms) throw new Error(`Floor "${floorData.name}" must have a rooms object`)
    const floor = generateFloor(grid, floorData, input.openSides, prev, input.stairPosition)
    floors.push(floor)
    prev = floor
  }

  const totalArea = floors.reduce((s, f) => s + f.rooms.reduce((rs, r) => rs + r.area, 0), 0)

  return {
    grid,
    floors,
    totalArea,
    boundingWidth:  grid.cols * grid.cellSize,
    boundingHeight: grid.rows * grid.cellSize
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// optimizeLayout
// ─────────────────────────────────────────────────────────────────────────────

const STAIR_POSITIONS = ['left', 'right', 'center']
const BOOL            = [true, false]

/**
 * Explores the configuration space and returns the top 3 DISTINCT layouts.
 *
 * "Distinct" means different spatial geometry — layouts that only differ
 * in openSides (which affects door placement but not room positions) are
 * deduplicated so the caller gets meaningfully different plans.
 *
 * Runs ~48 deterministic + 30 random configurations.
 *
 * @param {HouseInput} baseInput
 * @returns {Array<{ config: object, score: number, layout: House }>}
 */
function optimizeLayout(baseInput) {

  const results    = []
  const seenGeoms  = new Set()   // deduplicate by room geometry fingerprint

  function fingerprint(layout) {
    return layout.floors.map(f =>
      f.rooms
        .filter(r => r.name !== 'Gate')   // gate position is trivial
        .map(r => `${r.name}:${r.x},${r.y},${r.w},${r.h}`)
        .join('|')
    ).join('/')
  }

  function tryConfig(config) {
    const input = JSON.parse(JSON.stringify(baseInput))
    input.stairPosition = config.stairPosition
    input.openSides     = { front: config.front, left: config.left, right: config.right, back: false }
    input.floors.forEach(f => {
      if (f.name !== 'Ground') f.rooms.balcony = config.balcony ? 1 : 0
    })
    try {
      const layout = generateHouseLayout(input)
      const fp     = fingerprint(layout)
      if (seenGeoms.has(fp)) return   // skip geometrically identical layout
      seenGeoms.add(fp)
      const score = scoreLayout(layout)
      results.push({ config, score, layout })
    } catch {
      // Invalid config — skip
    }
  }

  // Deterministic grid
  for (const stairPosition of STAIR_POSITIONS)
    for (const front   of BOOL)
      for (const right of BOOL)
        for (const left of BOOL)
          for (const balcony of BOOL)
            tryConfig({ stairPosition, front, right, left, balcony })

  // Random samples — occasionally finds good configs the grid misses
  for (let i = 0; i < 30; i++) {
    tryConfig({
      stairPosition: STAIR_POSITIONS[Math.floor(Math.random() * STAIR_POSITIONS.length)],
      front:   Math.random() > 0.5,
      right:   Math.random() > 0.5,
      left:    Math.random() > 0.5,
      balcony: Math.random() > 0.5
    })
  }

  results.sort((a, b) => b.score - a.score)

  return results.slice(0, 3)
}

// ─────────────────────────────────────────────────────────────────────────────

module.exports = { generateHouseLayout, scoreLayout, optimizeLayout }

/**
 * @typedef {Object} HouseInput
 * @property {number}       plotWidth
 * @property {number}       plotHeight
 * @property {FloorInput[]} floors
 * @property {string}       [stairPosition]  "left" | "right" | "center"
 * @property {object}       [openSides]
 *
 * @typedef {Object} House
 * @property {import('./engine/grid').Grid}              grid
 * @property {import('./engine/floorGenerator').Floor[]} floors
 * @property {number}  totalArea
 * @property {number}  boundingWidth
 * @property {number}  boundingHeight
 */