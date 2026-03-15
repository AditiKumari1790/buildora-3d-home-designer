/**
 * engine/validation.js
 *
 * Two-phase validation:
 *
 *   Phase 1 — Structural (grid cells): runs immediately after placement.
 *     Ensures no room has zero/negative dimensions and minimum cell
 *     counts are met. Throws on failure so the optimizer skips the config.
 *
 *   Phase 2 — Connectivity: ensures every bedroom can reach the corridor.
 *     A disconnected bedroom is an invalid plan — not just a low score.
 *
 * Minimum cell sizes here are spatial minimums (can the room fit on the grid),
 * not habitable-space standards. Habitability is a scoring concern.
 */

const CELL_MINIMUMS = {
  Bedroom:  { w: 3, h: 3 },
  Bathroom: { w: 2, h: 2 },
  Corridor: { w: 2, h: 2 },
  Kitchen:  { w: 3, h: 2 },
  Living:   { w: 4, h: 2 },
  Stair:    { w: 2, h: 2 }
}

/**
 * @param {import('./rooms').Room[]} rooms
 * @throws {Error}
 */
function validateLayout(rooms) {

  // Phase 1: dimensions
  for (const room of rooms) {

    if (room.w <= 0 || room.h <= 0) {
      throw new Error(
        `"${room.name}" has invalid dimensions: w=${room.w} h=${room.h}`
      )
    }

    const key = room.name.startsWith('Bedroom') ? 'Bedroom' : room.name
    const min = CELL_MINIMUMS[key]
    if (!min) continue

    if (room.w < min.w) {
      throw new Error(
        `"${room.name}" too narrow: ${room.w} cells wide (minimum ${min.w})`
      )
    }

    if (room.h < min.h) {
      throw new Error(
        `"${room.name}" too shallow: ${room.h} cells deep (minimum ${min.h})`
      )
    }

  }

  // Phase 2: bedroom connectivity
  const corridor  = rooms.find(r => r.name === 'Corridor')
  const bedrooms  = rooms.filter(r => r.name.startsWith('Bedroom'))

  if (corridor && bedrooms.length > 0) {
    for (const bed of bedrooms) {
      if (!isAdjacentTo(bed, corridor)) {
        throw new Error(
          `"${bed.name}" is not adjacent to the Corridor — layout is non-navigable`
        )
      }
    }
  }

}

/**
 * Returns true if room A and room B share any wall segment.
 */
function isAdjacentTo(a, b) {
  const hTouch   = a.x + a.w === b.x || b.x + b.w === a.x
  const vTouch   = a.y + a.h === b.y || b.y + b.h === a.y
  const hOverlap = a.x < b.x + b.w && a.x + a.w > b.x
  const vOverlap = a.y < b.y + b.h && a.y + a.h > b.y
  return (hTouch && vOverlap) || (vTouch && hOverlap)
}

module.exports = validateLayout