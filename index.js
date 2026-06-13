const calculateGrid  = require('./engine/grid')
const generateFloor  = require('./engine/floorGenerator')
const _scorer        = require('./engine/scorer')

const scoreLayout     = _scorer
const scoreLayoutFull = _scorer.full

// SAFE CLONE
const clone = (obj) => {
  if (typeof structuredClone === 'function') return structuredClone(obj)
  return JSON.parse(JSON.stringify(obj))
}

const STAIR_POSITIONS = ['left', 'right', 'center']

// VALIDATION
function validateInput(input) {
  if (typeof input.plotWidth !== 'number' || input.plotWidth <= 0)
    throw new Error('plotWidth must be positive')

  if (typeof input.plotHeight !== 'number' || input.plotHeight <= 0)
    throw new Error('plotHeight must be positive')

  if (input.plotWidth < 30 || input.plotHeight < 30)
    throw new Error('Plot size must be at least 30 ft')

  if (!Array.isArray(input.floors) || input.floors.length === 0)
    throw new Error('floors must be non-empty')

  for (const f of input.floors) {
    if (!f.name) throw new Error('Floor must have name')
    if (typeof f.rooms !== 'object' || f.rooms === null)
      throw new Error(`Invalid rooms in ${f.name}`)
  }
}

// MAIN GENERATOR
function generateHouseLayout(input) {
  input = clone(input)
  validateInput(input)

  input.stairPosition = STAIR_POSITIONS.includes(input.stairPosition)
    ? input.stairPosition
    : 'right'

  input.openSides = {
    front: false,
    left: false,
    right: false,
    back: false,
    ...(input.openSides || {})
  }

  const grid = calculateGrid(input.plotWidth, input.plotHeight)

  const floors = []
  let prev = null

  // ✅ FIX: floorIndex added
  for (let i = 0; i < input.floors.length; i++) {
    const floorData = input.floors[i]

    const floor = generateFloor(
      grid,
      floorData,
      input.openSides,
      prev,
      input.stairPosition,
      i
    )

    if (!floor || !Array.isArray(floor.rooms)) {
      throw new Error(`Invalid floor output: ${floorData.name}`)
    }

    floors.push(floor)
    prev = floor
  }

  // ✅ FIX: safe area calculation
  const totalArea = floors.reduce((sum, f) => {
    return sum + (f.rooms || []).reduce((rs, r) => {
      return rs + (r.w && r.h ? r.w * r.h : 0)
    }, 0)
  }, 0)

  return {
    grid,
    floors,
    totalArea,
    boundingWidth:  grid.cols * grid.cellSize,
    boundingHeight: grid.rows * grid.cellSize
  }
}

// ✅ FIX: strong fingerprint
function fingerprint(layout) {
  return layout.floors.map((f) =>
    f.rooms
      .filter(r => r.name !== 'Gate')
      .map(r => `${r.name}:${r.x},${r.y},${r.w},${r.h}`)
      .sort()
      .join('|')
  ).join('||')
}

// OPTIMIZER
function optimizeLayout(baseInput) {
  const results = []
  const seen = new Set()

  const configs = [
    { stairPosition: 'left' },
    { stairPosition: 'right' },
    { stairPosition: 'center' }
  ]

  for (const config of configs) {
    const input = clone(baseInput)
    Object.assign(input, config)

    const layout = generateHouseLayout(input)
    const key = fingerprint(layout)

    if (seen.has(key)) continue
    seen.add(key)

    const score = scoreLayout(layout)

    results.push({ layout, score, config })
  }

  return results.sort((a, b) => b.score - a.score).slice(0, 3)
}

module.exports = {
  generateHouseLayout,
  scoreLayout,
  scoreLayoutFull,
  optimizeLayout
}