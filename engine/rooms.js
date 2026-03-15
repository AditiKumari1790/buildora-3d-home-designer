'use strict'
/**
 * engine/rooms.js — Architectural floor planner v5
 * 
 * Key fixes:
 * - Single corridor spanning full private zone height
 * - No duplicate room names
 * - Balcony spans full width (realistic Indian homes)
 * - Gate on correct open side
 * - All input counts (bedroom, bathroom) respected
 * - Rooms fill 100% of plot
 */

const STAIR_W_RATIO = 0.20
const STAIR_MIN_W   = 3
const MIN_BED_W     = 3
const CORRIDOR_W    = 2

function placeRooms(grid, zones, floorData, openSides, previousFloor, stairPosition) {
  const rooms = []
  const doors = []
  const W = grid.cols
  const H = grid.rows
  const isGround = floorData.name === 'Ground'

  // ── Stair: same x every floor ───────────────────────────────────────────
  let stairX, stairW
  if (previousFloor) {
    const prev = previousFloor.rooms.find(r => r.name === 'Stair')
    if (prev) { stairX = prev.x; stairW = prev.w }
  }
  if (stairX === undefined) {
    stairW = Math.max(STAIR_MIN_W, Math.round(W * STAIR_W_RATIO))
    stairX = stairPosition === 'left'  ? 0 :
             stairPosition === 'right' ? W - stairW :
             Math.floor((W - stairW) / 2)
  }

  function place(r) {
    if (!r || r.w <= 0 || r.h <= 0) return null
    if (r.x < 0 || r.y < 0 || r.x + r.w > W || r.y + r.h > H) return null
    if (rooms.some(e => overlaps(e, r))) return null
    rooms.push(r); return r
  }
  function get(name) { return rooms.find(r => r.name === name) ?? null }
  function link(a, b) {
    const ra = typeof a === 'string' ? get(a) : a
    const rb = typeof b === 'string' ? get(b) : b
    if (ra && rb) doors.push({ between: [ra.name, rb.name] })
  }

  // ── Inputs ──────────────────────────────────────────────────────────────
  const bedroomCount  = Math.max(0, floorData.rooms.bedroom  || 0)
  const bathroomCount = Math.max(0, Math.min(4, floorData.rooms.bathroom || 0))
  const hasLiving  = !!(floorData.rooms.living)
  const hasKitchen = !!(floorData.rooms.kitchen)
  const hasBalcony = !!(floorData.rooms.balcony) && !isGround

  const openSide = openSides.left  ? 'left'  :
                   openSides.right ? 'right' :
                   openSides.front ? 'front' :
                   openSides.back  ? 'back'  : 'front'

  // ── Zone heights ────────────────────────────────────────────────────────
  const parkH  = isGround ? grid.frontSetback : 0
  const startY = parkH
  const totalH = H - startY

  const minPrivH = bedroomCount > 0
    ? Math.ceil(bedroomCount / 2) * 3 + (bathroomCount > 0 ? 3 : 0)
    : bathroomCount > 0 ? 3 : 2

  const balconyH = hasBalcony ? Math.max(2, Math.round(totalH * 0.12)) : 0
  let livingH  = hasLiving ? Math.max(3, Math.round(totalH * 0.28)) : 0
  let serviceH = Math.max(3, Math.round(totalH * 0.22))
  let privateH = totalH - livingH - serviceH - balconyH

  while (privateH < minPrivH && (livingH > 2 || serviceH > 3)) {
    if (livingH > 2) livingH--; else serviceH--
    privateH = totalH - livingH - serviceH - balconyH
  }
  if (privateH < minPrivH) throw new Error(
    `Plot too shallow for ${bedroomCount}bed/${bathroomCount}bath on "${floorData.name}".`
  )

  let yPtr = startY
  const balconyY = hasBalcony ? yPtr : -1; if (hasBalcony) yPtr += balconyH
  const livingY  = yPtr;                   if (hasLiving)  yPtr += livingH
  const serviceY = yPtr;                   yPtr += serviceH
  const privateY = yPtr
  privateH = H - privateY

  // ═══ 1. PARKING ══════════════════════════════════════════════════════════
  if (isGround && parkH > 0) {
    const idealW  = Math.min(W, parkH * 2)
    const parkW   = Math.max(Math.round(W * 0.45), idealW)
    const clamped = Math.min(W, parkW)
    const parkX   = openSide === 'right' ? W - clamped :
                    openSide === 'left'  ? 0 :
                    Math.floor((W - clamped) / 2)

    place({ name: 'Parking', x: parkX, y: 0, w: clamped, h: parkH })

    // Gate marker on the open-side edge of parking (y=0, thin strip)
    // Placed as a sub-cell indicator — doesn't need its own room box
    // Instead mark with a special position stored in Parking's doors array
    // Actually: place gate as a 1-cell-deep room at the open side edge
    const gateOffset = openSide === 'left'  ? 0 :
                       openSide === 'right' ? clamped - 2 :
                       Math.floor((clamped - 2) / 2)
    const gx = parkX + gateOffset
    // Gate overlaps parking — that's fine architecturally (gate is IN the parking area)
    // Force-push gate without overlap check
    rooms.push({ name: 'Gate', x: Math.max(0, Math.min(W-2, gx)), y: 0, w: 2, h: 1 })

    // Open yard areas beside parking
    let yardIdx = 0
    if (parkX > 0) {
      yardIdx++
      place({ name: yardIdx === 1 ? 'OpenYard' : `OpenYard${yardIdx}`, x: 0, y: 0, w: parkX, h: parkH })
    }
    if (parkX + clamped < W) {
      yardIdx++
      place({ name: yardIdx === 1 ? 'OpenYard' : `OpenYard${yardIdx}`, x: parkX+clamped, y: 0, w: W-parkX-clamped, h: parkH })
    }
  }

  // ═══ 2. BALCONY ══════════════════════════════════════════════════════════
  if (hasBalcony && balconyH > 0) {
    // Full-width balcony — realistic for Indian homes
    place({ name: 'Balcony', x: 0, y: balconyY, w: W, h: balconyH })
  }

  // ═══ 3. LIVING ═══════════════════════════════════════════════════════════
  if (hasLiving && livingH > 0) {
    const idealW = Math.min(W, livingH * 2)
    if (W <= Math.round(livingH * 2.5)) {
      place({ name: 'Living', x: 0, y: livingY, w: W, h: livingH })
    } else {
      const livW = Math.max(idealW, Math.round(W * 0.62))
      const dinW = W - livW
      const livX = openSide === 'right' ? dinW : 0
      const dinX = livX === 0 ? livW : 0
      place({ name: 'Living', x: livX, y: livingY, w: livW, h: livingH })
      if (dinW >= 3) place({ name: 'Dining', x: dinX, y: livingY, w: dinW, h: livingH })
    }
  }

  // ═══ 4. SERVICE ══════════════════════════════════════════════════════════
  place({ name: 'Stair', x: stairX, y: serviceY, w: stairW, h: serviceH })

  if (hasKitchen) {
    const availW  = W - stairW
    const kitMaxW = Math.round(serviceH * 2.0)
    let kitX, kitW

    if (stairX === 0) {
      kitX = stairW
      kitW = Math.min(availW, Math.max(Math.round(availW * 0.70), kitMaxW))
    } else if (stairX + stairW === W) {
      kitW = Math.min(availW, Math.max(Math.round(availW * 0.70), kitMaxW))
      kitX = Math.max(0, stairX - kitW)
      kitW = stairX - kitX
    } else {
      const lw = stairX, rw = W - stairX - stairW
      if (lw >= rw) { kitX = 0; kitW = Math.min(lw, Math.max(Math.round(lw * 0.8), kitMaxW)) }
      else           { kitX = stairX + stairW; kitW = Math.min(rw, Math.max(Math.round(rw * 0.8), kitMaxW)) }
    }
    kitW = Math.max(3, kitW)
    place({ name: 'Kitchen', x: kitX, y: serviceY, w: kitW, h: serviceH })

    // Fill remaining service cells → Store/Utility (no duplicate names)
    const cover = new Array(W).fill(false)
    rooms.filter(r => r.y <= serviceY && r.y + r.h > serviceY)
         .forEach(r => { for (let i = r.x; i < r.x+r.w; i++) cover[i] = true })
    let rs = -1; let storeIdx = 0
    for (let i = 0; i <= W; i++) {
      if (!cover[i] && rs === -1) rs = i
      if ((cover[i] || i === W) && rs !== -1) {
        if (i - rs >= 2) {
          storeIdx++
          const sname = storeIdx === 1 ? 'Store' : `Store${storeIdx}`
          place({ name: sname, x: rs, y: serviceY, w: i-rs, h: serviceH })
        }
        rs = -1
      }
    }
  } else {
    // Upper floor: landing fills service row
    if (stairX > 0)
      place({ name: 'Landing', x: 0,           y: serviceY, w: stairX,        h: serviceH })
    if (stairX + stairW < W)
      place({ name: 'Landing2', x: stairX+stairW, y: serviceY, w: W-stairX-stairW, h: serviceH })
  }

  // ═══ 5. PRIVATE ZONE ═════════════════════════════════════════════════════
  if (bedroomCount > 0 || bathroomCount > 0) {
    placePrivate(W, H, privateY, privateH, bedroomCount, bathroomCount,
                 stairX, stairW, place, get)
  }

  // ═══ 6. DOORS ════════════════════════════════════════════════════════════
  link('Living',  'Dining')
  link('Living',  'Kitchen')
  link('Living',  'Stair')
  link('Kitchen', 'Stair')
  link('Stair',   'Landing')

  const corr = get('Corridor')
  if (corr) {
    link('Stair',   'Corridor')
    link('Landing', 'Corridor')
    for (let i = 1; i <= bedroomCount;  i++) link('Corridor', `Bedroom${i}`)
    for (let i = 1; i <= bathroomCount; i++) link('Corridor', i===1 ? 'Bathroom' : `Bathroom${i}`)
  } else {
    for (let i = 1; i <= bedroomCount;  i++) link('Stair', `Bedroom${i}`)
    for (let i = 1; i <= bathroomCount; i++) link('Stair', i===1 ? 'Bathroom' : `Bathroom${i}`)
  }

  return { rooms, doors }
}

/**
 * Private zone layout:
 *
 *  ┌──────────┬──────┬──────────┐  ← privateY
 *  │  Bed 1   │      │  Bed 2   │
 *  ├──────────┤ Corr ├──────────┤
 *  │  Bed 3   │      │          │
 *  ├──────────┼──────┼──────────┤  ← bathY
 *  │  Bath 1  │      │  Bath 2  │
 *  └──────────┴──────┴──────────┘  ← H
 *
 * Corridor is ONE room spanning full private height (bed+bath rows).
 * Bathrooms at back. Bedrooms fill top. No name duplication.
 */
function placePrivate(W, H, privateY, privateH, bedroomCount, bathroomCount,
                       stairX, stairW, place, get) {

  const bathH   = bathroomCount > 0 ? Math.max(3, Math.min(Math.round(privateH * 0.32), 5)) : 0
  const bedAreaH = privateH - bathH
  const bathY   = privateY + bedAreaH

  // Corridor: centred, spans FULL private height (bed + bath)
  let corridorX = -1
  if (bedroomCount >= 2) {
    corridorX = Math.floor((W - CORRIDOR_W) / 2)
  } else if (bedroomCount === 1) {
    corridorX = stairX === 0 ? W - CORRIDOR_W : 0
  }

  // Place ONE corridor spanning entire private zone
  if (corridorX >= 0) {
    place({ name: 'Corridor', x: corridorX, y: privateY, w: CORRIDOR_W, h: privateH })
  }

  const leftW  = corridorX >= 0 ? corridorX : W
  const rightX = corridorX >= 0 ? corridorX + CORRIDOR_W : -1
  const rightW = corridorX >= 0 ? W - rightX : 0

  const leftCount  = corridorX >= 0 ? Math.ceil(bedroomCount / 2)  : bedroomCount
  const rightCount = corridorX >= 0 ? Math.floor(bedroomCount / 2) : 0

  // ── Bedrooms (top part) ───────────────────────────────────────────────
  if (leftCount > 0 && leftW >= MIN_BED_W && bedAreaH > 0) {
    const bh = Math.floor(bedAreaH / leftCount)
    for (let i = 0; i < leftCount; i++) {
      const y = privateY + i * bh
      const h = i === leftCount-1 ? (privateY + bedAreaH) - y : bh
      place({ name: `Bedroom${i+1}`, x: 0, y, w: leftW, h })
    }
  }
  if (rightCount > 0 && rightW >= MIN_BED_W && bedAreaH > 0) {
    const bh = Math.floor(bedAreaH / rightCount)
    for (let i = 0; i < rightCount; i++) {
      const y = privateY + i * bh
      const h = i === rightCount-1 ? (privateY + bedAreaH) - y : bh
      place({ name: `Bedroom${leftCount+i+1}`, x: rightX, y, w: rightW, h })
    }
  }

  // ── Bathrooms (back row) ──────────────────────────────────────────────
  if (bathroomCount === 0 || bathH === 0) return

  if (bathroomCount === 1) {
    // Bathroom on left side (or full width if no corridor)
    if (corridorX >= 0 && leftW >= 3) {
      place({ name: 'Bathroom', x: 0, y: bathY, w: leftW, h: bathH })
      if (rightW >= 3) place({ name: 'Store2', x: rightX, y: bathY, w: rightW, h: bathH })
    } else {
      // No corridor or corridor on far edge — use full width
      place({ name: 'Bathroom', x: 0, y: bathY, w: W, h: bathH })
    }
    place({ name: 'Bathroom',  x: 0,      y: bathY, w: leftW,  h: bathH })
    if (rightW >= 3)
      place({ name: 'Bathroom2', x: rightX, y: bathY, w: rightW, h: bathH })
    else {
      // Not enough right band — split left band
      const hw = Math.floor(leftW / 2)
      // skip remove — just place both sides
      place({ name: 'Bathroom',  x: 0,  y: bathY, w: hw,       h: bathH })
      place({ name: 'Bathroom2', x: hw, y: bathY, w: leftW-hw, h: bathH })
    }
  } else {
    // 3-4 bathrooms: distribute across full back row (excluding corridor)
    const positions = []
    if (leftW >= 3) positions.push({ x: 0, w: leftW })
    if (rightW >= 3) positions.push({ x: rightX, w: rightW })
    // Split positions for extra bathrooms
    while (positions.length < bathroomCount && positions.length > 0) {
      const largest = positions.reduce((a, b) => a.w > b.w ? a : b)
      const idx = positions.indexOf(largest)
      const hw = Math.floor(largest.w / 2)
      positions.splice(idx, 1, { x: largest.x, w: hw }, { x: largest.x+hw, w: largest.w-hw })
    }
    positions.slice(0, bathroomCount).forEach((p, i) => {
      place({ name: i===0 ? 'Bathroom' : `Bathroom${i+1}`, x: p.x, y: bathY, w: p.w, h: bathH })
    })
  }
}

function overlaps(a, b) {
  return !(a.x + a.w <= b.x || b.x + b.w <= a.x ||
           a.y + a.h <= b.y || b.y + b.h <= a.y)
}

module.exports = placeRooms