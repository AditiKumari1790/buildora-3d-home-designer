'use strict'
/**
 * engine/zones.js
 * Divides usable floor rows into three bands.
 * Returns: { publicY, publicH, serviceY, serviceH, privateY, privateH }
 *
 * NOTE: rooms.js now handles all zone calculations internally for flexibility.
 * This file exists for compatibility — floorGenerator calls calculateZones
 * but rooms.js doesn't use the result (it recalculates based on actual rooms).
 */

const MIN_BED_H  = 3
const BATH_H     = 3

function calculateZones(grid, floorName, bedroomCount = 0) {
  const isGround = floorName === 'Ground'
  const yBase    = isGround ? grid.frontSetback : 0
  const available = isGround ? grid.usableRows : grid.rows

  if (available < 6) {
    throw new Error(`Floor "${floorName}" has only ${available} usable rows — plot is too shallow.`)
  }

  const minPrivate = bedroomCount > 0
    ? Math.ceil(bedroomCount / 2) * MIN_BED_H + BATH_H
    : 2

  let publicH  = Math.max(2, Math.round(available * 0.28))
  let serviceH = Math.max(2, Math.round(available * 0.22))
  let privateH = available - publicH - serviceH

  if (privateH < minPrivate) {
    const deficit = minPrivate - privateH
    const take = Math.min(serviceH - 2, deficit)
    serviceH -= take
    const rest = deficit - take
    if (rest > 0) publicH = Math.max(2, publicH - rest)
    privateH = available - publicH - serviceH
  }

  return {
    publicY:  yBase,
    publicH,
    serviceY: yBase + publicH,
    serviceH,
    privateY: yBase + publicH + serviceH,
    privateH
  }
}

module.exports = calculateZones