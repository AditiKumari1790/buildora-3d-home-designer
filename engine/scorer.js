'use strict'
/**
 * engine/scorer.js
 * Scores a House layout 0-200.
 */

function scoreLayout(house) {
  let score = 0
  const { floors, totalArea, boundingWidth, boundingHeight, grid } = house
  const plotArea = boundingWidth * boundingHeight

  // 1. Space efficiency (0-60)
  const efficiency = Math.min(1, totalArea / plotArea)
  score += Math.round(efficiency * 60)

  // 2. Room aspect ratio balance (0-40)
  let penalty = 0
  for (const floor of floors) {
    for (const room of floor.rooms) {
      if (room.name === 'Gate') continue
      const ratio = Math.max(room.w, room.h) / Math.min(room.w, room.h)
      if (ratio > 4) penalty += 2
      else if (ratio > 3) penalty += 1
    }
  }
  score += Math.max(0, 40 - penalty)

  // 3. Bedroom count reward (0-30)
  const totalBeds = floors.reduce((s, f) =>
    s + f.rooms.filter(r => r.name.startsWith('Bedroom')).length, 0)
  score += Math.min(30, totalBeds * 7)

  // 4. Privacy: bedrooms in back zone (0-30)
  let privacyScore = 30
  const gridRows = grid ? grid.rows : 20
  for (const floor of floors) {
    for (const room of floor.rooms) {
      if (!room.name.startsWith('Bedroom')) continue
      const relY = room.y / gridRows
      if (relY < 0.4) privacyScore -= 5
      else if (relY < 0.6) privacyScore -= 2
    }
  }
  score += Math.max(0, privacyScore)

  // 5. Connectivity via doors (0-20)
  let connectivity = 0
  for (const floor of floors) {
    const doors = floor.doors || []
    const connected = new Set()
    for (const d of doors) { connected.add(d.between[0]); connected.add(d.between[1]) }
    const names = new Set(floor.rooms.map(r => r.name))
    if (names.has('Living')   && connected.has('Living'))   connectivity += 3
    if (names.has('Kitchen')  && connected.has('Kitchen'))  connectivity += 3
    if (names.has('Corridor') && connected.has('Corridor')) connectivity += 4
    if (names.has('Bathroom') && connected.has('Bathroom')) connectivity += 3
    const bedCount = [...names].filter(n => n.startsWith('Bedroom')).length
    const connBeds = [...connected].filter(n => n.startsWith('Bedroom')).length
    if (bedCount > 0) connectivity += Math.round((connBeds / bedCount) * 7)
  }
  score += Math.min(20, connectivity)

  // 6. Stair presence (0-10)
  if (floors.length > 1) {
    const allHaveStair = floors.every(f => f.rooms.some(r => r.name === 'Stair'))
    score += allHaveStair ? 10 : 5
  } else {
    score += 10
  }

  // 7. Bathroom on each floor with bedrooms (0-10)
  let bathScore = 0
  for (const floor of floors) {
    const hasBeds = floor.rooms.some(r => r.name.startsWith('Bedroom'))
    const hasBath = floor.rooms.some(r => r.name === 'Bathroom')
    if (hasBeds && hasBath) bathScore += Math.ceil(10 / floors.length)
  }
  score += Math.min(10, bathScore)

  return Math.min(200, Math.max(0, Math.round(score)))
}

module.exports = scoreLayout