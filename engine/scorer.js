'use strict'
const SQUARISH_ROOMS = new Set(['Bedroom', 'Living', 'Dining', 'Bathroom'])

function scoreLayout(house) {
  let score = 0
  const { floors = [], grid } = house
  const plotCols = grid ? grid.cols : 12
  const plotRows = grid ? grid.rows : 20
  let totalEfficiency = 0

  for (const floor of floors) {
    const uniqueCells = new Set()
    for (const r of floor.rooms || []) {
      if (r.name === 'Gate') continue
      for (let ry = r.y; ry < r.y + r.h; ry++)
        for (let rx = r.x; rx < r.x + r.w; rx++)
          uniqueCells.add(ry * 1000 + rx)
    }
    totalEfficiency += (plotCols * plotRows) ? uniqueCells.size / (plotCols * plotRows) : 0
  }

  const efficiency = floors.length ? Math.min(1, totalEfficiency / floors.length) : 0
  const efficiencyPct = Math.round(efficiency * 100)
  score += Math.round(efficiency * 30)

  let penalty = 0
  for (const floor of floors) {
    for (const room of floor.rooms || []) {
      if (room.name === 'Gate') continue
      const key = room.name.startsWith('Bedroom') ? 'Bedroom' 
                : room.name.startsWith('Bathroom') ? 'Bathroom' 
                : room.name
      if (!SQUARISH_ROOMS.has(key)) continue
      const ratio = Math.max(room.w, room.h) / Math.min(room.w, room.h)
      if (ratio > 4) penalty += 2
      else if (ratio > 3) penalty += 1
    }
  }
  score += Math.max(0, 20 - penalty)

  // FIX #10: Bedroom scoring now scales based on requested bedrooms
  const requestedBeds = floors.reduce((s, f) => {
    const fd = f.requestedRooms || f.rooms || {}
    return s + (typeof fd.bedroom === 'number' ? fd.bedroom : 0)
  }, 0)
  const totalBeds = floors.reduce((s, f) => 
    s + (f.rooms || []).filter(r => r.name.startsWith('Bedroom')).length, 0
  )
  
  if (requestedBeds > 0) {
    // Award points based on % of requested bedrooms achieved
    const ratio = Math.min(1, totalBeds / requestedBeds)
    score += Math.round(ratio * 15)
  } else {
    // No bedrooms requested, award moderate score
    score += Math.min(15, totalBeds * 4)
  }

  let privacyScore = 15
  for (const floor of floors) {
    const living = (floor.rooms || []).find(r => r.name === 'Living')
    for (const room of floor.rooms || []) {
      if (!room.name.startsWith('Bedroom')) continue
      // Penalize bedrooms that overlap with or are in front of living room
      if (living && room.y < living.y + living.h) privacyScore -= 3
    }
  }
  score += Math.max(0, privacyScore)

  let connectivity = 0
  for (const floor of floors) {
    const doors = floor.doors || []
    const graph = {}
    for (const r of floor.rooms || []) graph[r.name] = new Set()
    for (const d of doors) {
      if (!d.between) continue
      const [a, b] = d.between
      if (graph[a] && graph[b]) {
        graph[a].add(b)
        graph[b].add(a)
      }
    }
    const start = graph['Living'] ? 'Living' : 'Stair'
    if (!start || !graph[start]) continue
    const visited = new Set([start])
    const queue = [start]
    while (queue.length) {
      const node = queue.shift()
      for (const nei of graph[node]) {
        if (!visited.has(nei)) {
          visited.add(nei)
          queue.push(nei)
        }
      }
    }
    connectivity += (visited.size / (Object.keys(graph).length || 1)) * 10
  }
  score += Math.min(10, Math.round(connectivity / (floors.length || 1)))

  if (floors.length > 1) {
    score += floors.every(f => (f.rooms || []).some(r => r.name === 'Stair')) ? 5 : 2
  } else {
    score += 5
  }

  let bathScore = 0
  for (const floor of floors) {
    if ((floor.rooms || []).some(r => r.name.startsWith('Bedroom')) 
        && (floor.rooms || []).some(r => r.name.startsWith('Bathroom')))
      bathScore += Math.ceil(5 / (floors.length || 1))
  }
  score += Math.min(5, bathScore)

  let overlapPenalty = 0
  for (const floor of floors) {
    const r = floor.rooms || []
    for (let i = 0; i < r.length; i++) {
      for (let j = i + 1; j < r.length; j++) {
        const a = r[i], b = r[j]
        if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y)
          overlapPenalty += 2
      }
    }
  }
  score -= overlapPenalty

  return { score: Math.min(100, Math.max(0, Math.round(score))), efficiency: efficiencyPct }
}

function scoreLayoutNumber(house) {
  return scoreLayout(house).score
}

module.exports = scoreLayoutNumber
module.exports.full = scoreLayout