'use strict'
// FIX #5: Improved external door placement logic
function addDoors(rooms, logicalDoors, grid, openSides) {
  const roomMap = new Map(rooms.map(r => [r.name, r]))
  
  logicalDoors.forEach(({ between: [nameA, nameB] }) => {
    const a = roomMap.get(nameA)
    const b = roomMap.get(nameB)
    if (!a || !b) return
    
    // Right edge of A touches left edge of B
    if (a.x + a.w === b.x) {
      const os = Math.max(a.y, b.y)
      const oe = Math.min(a.y + a.h, b.y + b.h)
      if (oe > os) {
        const mid = Math.floor((os + oe) / 2)
        attachDoor(a, 'right', mid - a.y)
        attachDoor(b, 'left', mid - b.y)
      }
      return
    }
    
    // Left edge of A touches right edge of B
    if (b.x + b.w === a.x) {
      const os = Math.max(a.y, b.y)
      const oe = Math.min(a.y + a.h, b.y + b.h)
      if (oe > os) {
        const mid = Math.floor((os + oe) / 2)
        attachDoor(a, 'left', mid - a.y)
        attachDoor(b, 'right', mid - b.y)
      }
      return
    }
    
    // Bottom edge of A touches top edge of B
    if (a.y + a.h === b.y) {
      const os = Math.max(a.x, b.x)
      const oe = Math.min(a.x + a.w, b.x + b.w)
      if (oe > os) {
        const mid = Math.floor((os + oe) / 2)
        attachDoor(a, 'bottom', mid - a.x)
        attachDoor(b, 'top', mid - b.x)
      }
      return
    }
    
    // Top edge of A touches bottom edge of B
    if (b.y + b.h === a.y) {
      const os = Math.max(a.x, b.x)
      const oe = Math.min(a.x + a.w, b.x + b.w)
      if (oe > os) {
        const mid = Math.floor((os + oe) / 2)
        attachDoor(a, 'top', mid - a.x)
        attachDoor(b, 'bottom', mid - b.x)
      }
      return
    }
  })
  
  // FIX #5: Improved external door placement fallback logic
  if (openSides.front) {
    const living = roomMap.get('Living')
    const dining = roomMap.get('Dining')
    const kitchen = roomMap.get('Kitchen')
    const foyer = roomMap.get('Foyer')
    
    // Priority: Living > Dining > Kitchen > Foyer > non-private room > any room
    const target = living 
      || dining 
      || kitchen 
      || foyer
      || rooms.filter(r => 
          !r.name.startsWith('Bedroom') && 
          !r.name.startsWith('Bathroom') &&
          r.name !== 'Gate'
        ).sort((a, b) => a.y - b.y)[0]
      || rooms.filter(r => r.name !== 'Gate').sort((a, b) => a.y - b.y)[0]
    
    if (target) {
      attachDoor(target, 'top', Math.floor(target.w / 2))
    }
  }
  
  return rooms
}

function attachDoor(room, side, offset) {
  if (!room.doors) room.doors = []
  if (!room.doors.some(d => d.side === side && d.offset === offset))
    room.doors.push({ side, offset })
}

module.exports = addDoors