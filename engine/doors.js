/**
 * engine/doors.js
 *
 * Resolves logical door connections into physical wall positions.
 *
 * For every adjacent pair of rooms, we:
 *   1. Find the shared wall segment (overlapping edge)
 *   2. Place the door at the midpoint of that shared segment
 *
 * This works for any spatial arrangement — left/right adjacency,
 * top/bottom adjacency — without hard-coding assumptions about
 * which side any room sits on.
 *
 * A door is described as:
 *   { side: "right" | "left" | "top" | "bottom", offset: number }
 *
 * "side" is from the perspective of the room it's attached to.
 * "offset" is the cell index along that wall where the door center sits.
 */

/**
 * @param {import('./rooms').Room[]} rooms
 * @param {import('./rooms').Door[]} logicalDoors  - from rooms.js
 * @param {import('./grid').Grid}    grid
 * @param {import('./rooms').OpenSides} openSides
 * @returns {import('./rooms').Room[]}
 */
function addDoors(rooms, logicalDoors, grid, openSides) {

  const roomMap = new Map(rooms.map(r => [r.name, r]))

  // ── Derive doors from adjacency geometry ─────────────────────────────────

  logicalDoors.forEach(({ between: [nameA, nameB] }) => {

    const a = roomMap.get(nameA)
    const b = roomMap.get(nameB)
    if (!a || !b) return

    // Check right edge of A == left edge of B (A is left of B)
    if (a.x + a.w === b.x) {
      const overlapStart = Math.max(a.y, b.y)
      const overlapEnd   = Math.min(a.y + a.h, b.y + b.h)
      if (overlapEnd > overlapStart) {
        const mid = Math.floor((overlapStart + overlapEnd) / 2)
        attachDoor(a, 'right',  mid - a.y)
        attachDoor(b, 'left',   mid - b.y)
      }
      return
    }

    // Check left edge of A == right edge of B (A is right of B)
    if (b.x + b.w === a.x) {
      const overlapStart = Math.max(a.y, b.y)
      const overlapEnd   = Math.min(a.y + a.h, b.y + b.h)
      if (overlapEnd > overlapStart) {
        const mid = Math.floor((overlapStart + overlapEnd) / 2)
        attachDoor(a, 'left',   mid - a.y)
        attachDoor(b, 'right',  mid - b.y)
      }
      return
    }

    // Check bottom edge of A == top edge of B (A is above B)
    if (a.y + a.h === b.y) {
      const overlapStart = Math.max(a.x, b.x)
      const overlapEnd   = Math.min(a.x + a.w, b.x + b.w)
      if (overlapEnd > overlapStart) {
        const mid = Math.floor((overlapStart + overlapEnd) / 2)
        attachDoor(a, 'bottom', mid - a.x)
        attachDoor(b, 'top',    mid - b.x)
      }
      return
    }

    // Check top edge of A == bottom edge of B (A is below B)
    if (b.y + b.h === a.y) {
      const overlapStart = Math.max(a.x, b.x)
      const overlapEnd   = Math.min(a.x + a.w, b.x + b.w)
      if (overlapEnd > overlapStart) {
        const mid = Math.floor((overlapStart + overlapEnd) / 2)
        attachDoor(a, 'top',    mid - a.x)
        attachDoor(b, 'bottom', mid - b.x)
      }
      return
    }

    // Rooms in the logical connection are not actually adjacent — flag it
    // (this is a placement bug, not a door bug)
    console.warn(`[doors] "${nameA}" and "${nameB}" are connected but not spatially adjacent`)

  })

  // ── Main entry door ────────────────────────────────────────────────────────

  const living = roomMap.get('Living')
  if (living && openSides.front) {
    attachDoor(living, 'top', Math.floor(living.w / 2))
  }

  return rooms
}

function attachDoor(room, side, offset) {
  if (!room.doors) room.doors = []
  // Avoid duplicate doors on the same side at the same offset
  const exists = room.doors.some(d => d.side === side && d.offset === offset)
  if (!exists) room.doors.push({ side, offset })
}

module.exports = addDoors