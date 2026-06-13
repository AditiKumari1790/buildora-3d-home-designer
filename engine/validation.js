'use strict'
// FIX #6: Validation now logs warnings instead of returning unused array
const CELL_MINIMUMS = {
  Bedroom:      { w: 3, h: 3 },
  Bathroom:     { w: 2, h: 2 },
  Corridor:     { w: 1, h: 2 },
  Kitchen:      { w: 3, h: 2 },
  Living:       { w: 4, h: 3 },
  Stair:        { w: 2, h: 2 },
  WalkInCloset: { w: 2, h: 2 }
}

function validateLayout(rooms) {
  const warnings = []
  for (const room of rooms) {
    if (room.w <= 0 || room.h <= 0) continue
    const key = room.name.startsWith('Bedroom') ? 'Bedroom'
              : room.name.startsWith('WalkInCloset') ? 'WalkInCloset'
              : room.name
    const min = CELL_MINIMUMS[key]
    if (!min) continue
    if (room.w < min.w) 
      warnings.push(`"${room.name}" narrower than ideal: ${room.w} (min ${min.w})`)
    if (room.h < min.h) 
      warnings.push(`"${room.name}" shallower than ideal: ${room.h} (min ${min.h})`)
  }
  
  // FIX #6: Log warnings to console instead of returning unused array
  if (warnings.length > 0) {
    console.warn('⚠️  Layout validation warnings:')
    warnings.forEach(w => console.warn('   - ' + w))
  }
  
  return warnings
}

module.exports = validateLayout