'use strict'
/**
 * engine/rooms.js — FULL REWRITE
 *
 * Real-world layout rules:
 *  1. Bedrooms are squarish  (AR <= 1.5, never more than 1.6)
 *  2. Every room gets width + depth labels (handled in floorGenerator breadth/length)
 *  3. Leftover space ALWAYS becomes ExtraRoom automatically
 *  4. Utility is always smaller (narrower) than Kitchen
 *  5. Corridor is 2 cells wide minimum (real-world ~2 ft at 1ft cells = passable hall)
 *  6. Wall thickness already subtracted in grid.js (cols/rows are net interior)
 *  7. All proportions reflect a real house: living at front, bedrooms at back,
 *     kitchen/stair in service band, corridor spine in private zone
 */

const WALL_T   = 0.5   // interior wall thickness in cells (informational)
const CORR_MIN = 2     // minimum corridor width in cells (~2 ft)

function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)) }
function overlaps(a, b) {
  return !(a.x + a.w <= b.x || b.x + b.w <= a.x ||
           a.y + a.h <= b.y || b.y + b.h <= a.y)
}

// Real-world minimum dimensions (in 1-ft cells)
const MIN_DIM = {
  Living:       { w: 10, h: 10 },  // 10x10 ft minimum living room
  Dining:       { w:  8, h:  8 },
  Kitchen:      { w:  9, h:  8 },  // wider kitchen — min 9 ft
  Utility:      { w:  3, h:  4 },  // always smaller than kitchen
  Bedroom:      { w:  9, h:  9 },  // squarish 9x9 minimum
  Bathroom:     { w:  4, h:  5 },  // 4x5 ft minimum bathroom
  Corridor:     { w:  2, h:  4 },
  Stair:        { w:  3, h:  4 },
  Balcony:      { w:  4, h:  3 },
  ExtraRoom:    { w:  6, h:  6 },
  WalkInCloset: { w:  4, h:  4 },
}

function placeRooms(grid, floorData, openSides, previousFloor, stairPosition) {
  const rooms = [], doors = []
  const W = grid.cols
  const H = grid.rows
  const isGround = floorData.name === 'Ground'

  // Corridor: 2 cells wide minimum, scale up slightly on wider plots
  const CORR_W = Math.max(CORR_MIN, Math.ceil(W * 0.10))

  // ─── helpers ──────────────────────────────────────────────────────────
  function place(r) {
    if (!r || r.w <= 0 || r.h <= 0) return null
    if (r.x < 0 || r.y < 0 || r.x + r.w > W || r.y + r.h > H) return null
    if (rooms.some(e => overlaps(e, r))) return null
    rooms.push(r); return r
  }
  function push(r) {   // force-push (gate can overlap parking boundary)
    if (r && r.w > 0 && r.h > 0) { rooms.push(r); return r }
    return null
  }
  function get(n) { return rooms.find(r => r.name === n) || null }
  function link(a, b) {
    const ra = typeof a === 'string' ? get(a) : a
    const rb = typeof b === 'string' ? get(b) : b
    if (ra && rb) doors.push({ between: [ra.name, rb.name] })
  }

  const ri = floorData.rooms || {}
  let bedroomCount  = clamp(ri.bedroom  || 0, 0, 4)
  let bathroomCount = clamp(ri.bathroom || 0, 0, 3)
  const hasLiving    = !!ri.living
  const hasKitchen   = !!ri.kitchen
  const hasBalcony   = !!ri.balcony && !isGround
  const hasWIC = Number(ri.walkInCloset) > 0

  const openSide = openSides.front ? 'front'
                 : openSides.left  ? 'left'
                 : openSides.right ? 'right'
                 : openSides.back  ? 'back'
                 : 'front'

  // ─── stair x locked across floors ─────────────────────────────────────
  let stairX, stairW
  if (previousFloor) {
    const ps = previousFloor.rooms.find(r => r.name === 'Stair')
    if (ps) { stairX = ps.x; stairW = ps.w }
  }
  if (stairX === undefined) {
    stairW = clamp(Math.round(W * 0.12), 3, 4)
    stairX = stairPosition === 'left'  ? 0
           : stairPosition === 'right' ? W - stairW
           : Math.floor((W - stairW) / 2)
  }

  // ─── zone heights ──────────────────────────────────────────────────────
  // Ground floor:  [parking/setback] [living+dining] [service/kitchen/stair] [private/bedrooms]
  // Upper floors:  [balcony?] [landing] [private/bedrooms]
  //
  // Real-world proportions (of usable height after setback):
  //   public zone  (living/dining):  ~30%
  //   service zone (kitchen/stair):  ~20%
  //   private zone (bedrooms/baths): ~50%

  const parkH  = isGround ? grid.frontSetback : 0
  const startY = parkH
  const totalH = H - startY

  // Balcony: shallow slab, ~3 ft
  const balconyH = hasBalcony ? Math.max(3, Math.round(totalH * 0.08)) : 0

  // Service row height = stair needs at least 4 cells (real staircase ~4 ft run per floor)
  const serviceH = Math.max(4, Math.round(totalH * 0.18))

  // Bathroom: 5 rows (5 ft) is a comfortable bathroom
  const bathH = bathroomCount > 0 ? 5 : 0

  // Bedroom: squarish — height per bedroom = width of bedroom column / 1.0–1.5 AR
  // Each side of the corridor gets half the width
  const bedColW = Math.floor((W - CORR_W) / 2)
  // AR target 1.2 = almost square; h = bedColW / 1.2
  const bedHEach = Math.max(9, Math.round(bedColW / 1.2))
  const totalBedsLeft  = Math.ceil(bedroomCount / 2)
  const totalBedsRight = bedroomCount - totalBedsLeft
  const bedsOnTallerSide = Math.max(totalBedsLeft, totalBedsRight)
  const minBedZoneH = bedsOnTallerSide * bedHEach

  // Private zone must fit beds + baths
  const minPrivateH = minBedZoneH + bathH + (hasWIC ? 5 : 0)

  // Living zone height: make it squarish relative to living width (~60% of W)
  const livingColW = Math.round(W * 0.60)
  let livingH = hasLiving
    ? clamp(Math.round(livingColW * 0.85), 10, Math.floor(totalH * 0.35))
    : 0

  // Ensure everything fits; shrink living if needed
  let privateH = totalH - balconyH - livingH - serviceH
  while (privateH < minPrivateH && livingH > 10) {
    livingH--
    privateH = totalH - balconyH - livingH - serviceH
  }
  // Last resort: drop bathrooms/bedrooms if plot is tiny
  while (privateH < bathH + 9 && bedroomCount > 0) {
    bedroomCount--
  }
  if (privateH < bathH) bathroomCount = 0

  privateH = totalH - balconyH - livingH - serviceH

  // y pointers
  let yPtr = startY
  const balconyY = yPtr; if (hasBalcony && balconyH > 0) yPtr += balconyH
  const livingY  = yPtr; if (hasLiving  && livingH > 0)  yPtr += livingH
  const serviceY = yPtr; yPtr += serviceH
  const privateY = yPtr
  const privH    = H - privateY

  // ─── 1. PARKING + GATE ───────────────────────────────────────────────
  if (isGround && parkH > 0) {
    const pkW = clamp(Math.round(W * 0.55), Math.round(W * 0.40), Math.round(W * 0.65))
    let px = openSide === 'left'  ? 0
           : openSide === 'right' ? W - pkW
           : Math.floor((W - pkW) / 2)
    px = clamp(px, 0, W - pkW)
    place({ name: 'Parking', x: px, y: 0, w: pkW, h: parkH })

    const gw = 3   // gate width ~3 ft
    let gx, gy, gw2, gh2
    if (openSide === 'left') {
      gx = 0; gy = 0; gw2 = 1; gh2 = parkH
    } else if (openSide === 'right') {
      gx = W - 1; gy = 0; gw2 = 1; gh2 = parkH
    } else if (openSide === 'back') {
      gx = px + Math.floor((pkW - gw) / 2); gy = H - 1; gw2 = gw; gh2 = 1
    } else {
      gx = clamp(px + Math.floor((pkW - gw) / 2), 0, W - gw)
      gy = 0; gw2 = gw; gh2 = 1
    }
    push({ name: 'Gate', x: gx, y: gy, w: gw2, h: gh2 })

    // Remaining ground coverage beside parking
    if (px > 0)
      place({ name: 'Garage', x: 0, y: 0, w: px, h: parkH })
    if (px + pkW < W)
      place({ name: 'Garage2', x: px + pkW, y: 0, w: W - px - pkW, h: parkH })
  }

  // ─── 2. BALCONY ────────────────────────────────────────────────────────
  if (hasBalcony && balconyH > 0)
    place({ name: 'Balcony', x: 0, y: balconyY, w: W, h: balconyH })

  // ─── 3. LIVING + DINING ────────────────────────────────────────────────
  if (hasLiving && livingH > 0) {
    const lw = Math.round(W * 0.60)
    const dw = W - lw
    const lAR = Math.max(lw, livingH) / Math.min(lw, livingH)
    const dAR = dw >= MIN_DIM.Dining.w ? Math.max(dw, livingH) / Math.min(dw, livingH) : 99
    if (dw >= MIN_DIM.Dining.w && lAR <= 2.0 && dAR <= 2.0) {
      const leftFirst = openSide !== 'right'
      place({ name: 'Living', x: leftFirst ? 0  : dw, y: livingY, w: lw, h: livingH })
      place({ name: 'Dining', x: leftFirst ? lw : 0,  y: livingY, w: dw, h: livingH })
    } else {
      place({ name: 'Living', x: 0, y: livingY, w: W, h: livingH })
    }
  }

  // ─── 4. SERVICE ROW (Kitchen + Stair + Utility) ───────────────────────
  place({ name: 'Stair', x: stairX, y: serviceY, w: stairW, h: serviceH })

  if (isGround && hasKitchen) {
    const leftGap  = stairX
    const rightGap = W - stairX - stairW

    // Kitchen gets the LARGER gap; Utility (smaller) fills the other gap
    // Kitchen is boosted: utility capped at 25% of kitchen width
    if (leftGap >= rightGap && leftGap >= MIN_DIM.Kitchen.w) {
      place({ name: 'Kitchen', x: 0, y: serviceY, w: leftGap, h: serviceH })
      const utilW = clamp(rightGap, 3, Math.floor(leftGap * 0.40))
      if (rightGap >= 3)
        place({ name: 'Utility', x: stairX + stairW, y: serviceY, w: utilW, h: serviceH })
    } else if (rightGap >= MIN_DIM.Kitchen.w) {
      place({ name: 'Kitchen', x: stairX + stairW, y: serviceY, w: rightGap, h: serviceH })
      const utilW = clamp(leftGap, 3, Math.floor(rightGap * 0.40))
      if (leftGap >= 3)
        place({ name: 'Utility', x: 0, y: serviceY, w: utilW, h: serviceH })
    } else {
      // Tight plot — just kitchen, no utility
      if (leftGap >= 4)
        place({ name: 'Kitchen', x: 0, y: serviceY, w: leftGap, h: serviceH })
      else if (rightGap >= 4)
        place({ name: 'Kitchen', x: stairX + stairW, y: serviceY, w: rightGap, h: serviceH })
    }
  } else if (!isGround) {
    const leftGap  = stairX
    const rightGap = W - stairX - stairW
    if (leftGap > 0)
      place({ name: 'Landing', x: 0, y: serviceY, w: leftGap, h: serviceH })
    if (rightGap > 0)
      place({ name: 'Landing2', x: stairX + stairW, y: serviceY, w: rightGap, h: serviceH })
  } else {
    // Ground, no kitchen — small utility strips
    if (stairX >= 3)
      place({ name: 'Utility', x: 0, y: serviceY, w: stairX, h: serviceH })
    if (W - stairX - stairW >= 3)
      place({ name: 'Utility2', x: stairX + stairW, y: serviceY, w: W - stairX - stairW, h: serviceH })
  }

  // ─── 5. PRIVATE ZONE ─────────────────────────────────────────────────
  if (privH >= 4) {
    placePrivate({
      W, H, privateY, privH,
      bedroomCount, bathroomCount,
      hasWIC, bathH,
      CORR_W,
      place, get, rooms
    })
  }

  // ─── 6. FILL LEFTOVER SPACE WITH ExtraRoom ───────────────────────────
  // After all placement, find uncovered cells row by row and fill with ExtraRoom
  fillLeftover(rooms, W, H, startY, place)

  // ─── 7. DOORS ────────────────────────────────────────────────────────
  link('Living', 'Dining')
  link('Living', 'Kitchen')
  link('Living', 'Stair')
  link('Dining', 'Kitchen')
  link('Kitchen', 'Stair')
  link('Stair', 'Landing')
  link('Stair', 'Landing2')
  link('Stair', 'Corridor')
  link('Landing', 'Corridor')
  link('Landing2', 'Corridor')

  const corr = get('Corridor')
  const hub  = corr ? 'Corridor' : 'Stair'
  for (let i = 1; i <= bedroomCount;  i++) link(hub, 'Bedroom'  + i)
  for (let i = 1; i <= bathroomCount; i++) link(hub, i === 1 ? 'Bathroom' : 'Bathroom' + i)
  if (hasWIC) link(hub, 'WalkInCloset')
  // Link ExtraRooms to corridor/stair too
  const extras = rooms.filter(r => r.name.startsWith('ExtraRoom'))
  extras.forEach(er => link(hub, er.name))

  return { rooms, doors }
}

// ── PRIVATE ZONE PLACEMENT ─────────────────────────────────────────────────
function placePrivate({ W, H, privateY, privH, bedroomCount, bathroomCount,
                        hasWIC, bathH, CORR_W, place, get, rooms }) {

  // Corridor always runs down the centre of the private zone
  const corridorX = Math.floor(W / 2) - Math.floor(CORR_W / 2)
  const leftW   = corridorX
  const rightX  = corridorX + CORR_W
  const rightW  = W - rightX

  // Corridor spans full private zone height
  place({ name: 'Corridor', x: corridorX, y: privateY, w: CORR_W, h: privH })

  // Distribute bedrooms: left side gets ceil(n/2), right gets floor(n/2)
  const leftBeds  = Math.ceil(bedroomCount / 2)
  const rightBeds = bedroomCount - leftBeds

  // Bedroom zone height = privH minus bath row (and WIC row if any)
  const wicH  = hasWIC ? 5 : 0
  const bedZoneH = privH - bathH - wicH
  if (bedZoneH < 4) return

  // Stack bedrooms — squarish: each bedroom h = bedZoneH / count on that side
  if (leftBeds > 0 && leftW >= MIN_DIM.Bedroom.w)
    stackBedrooms(0, leftW, privateY, bedZoneH, leftBeds, 1, place)
  if (rightBeds > 0 && rightW >= MIN_DIM.Bedroom.w)
    stackBedrooms(rightX, rightW, privateY, bedZoneH, rightBeds, leftBeds + 1, place)

  const bathY = privateY + bedZoneH
  if (bathY + bathH > H) return

  // ── Bathrooms ──
  if (bathroomCount > 0 && bathH > 0) {
    if (bathroomCount === 1) {
      // One bathroom: takes left side; right side is open for ExtraRoom (auto-fill)
      if (leftW >= MIN_DIM.Bathroom.w)
        place({ name: 'Bathroom', x: 0, y: bathY, w: leftW, h: bathH })
    } else if (bathroomCount === 2) {
      if (leftW >= MIN_DIM.Bathroom.w)
        place({ name: 'Bathroom',  x: 0,      y: bathY, w: leftW,  h: bathH })
      if (rightW >= MIN_DIM.Bathroom.w)
        place({ name: 'Bathroom2', x: rightX, y: bathY, w: rightW, h: bathH })
    } else {
      // 3 bathrooms: split left side in two
      const hw = Math.floor(leftW / 2)
      if (hw >= MIN_DIM.Bathroom.w) {
        place({ name: 'Bathroom',  x: 0,  y: bathY, w: hw,         h: bathH })
        place({ name: 'Bathroom3', x: hw, y: bathY, w: leftW - hw, h: bathH })
      } else {
        place({ name: 'Bathroom',  x: 0, y: bathY, w: leftW, h: bathH })
      }
      if (rightW >= MIN_DIM.Bathroom.w)
        place({ name: 'Bathroom2', x: rightX, y: bathY, w: rightW, h: bathH })
    }
  }

  // ── Walk-in Closet ──
  if (hasWIC && wicH > 0) {
    const wicY = bathY + bathH
    if (wicY + wicH <= H && leftW >= MIN_DIM.WalkInCloset.w)
      place({ name: 'WalkInCloset', x: 0, y: wicY, w: leftW, h: wicH })
  }
}

// ── SQUARISH BEDROOM STACKER ────────────────────────────────────────────────
function stackBedrooms(x, w, y, totalH, count, startIdx, place) {
  if (count <= 0 || w < 6 || totalH < 6) return
  const baseH = Math.floor(totalH / count)
  const heights = Array(count).fill(baseH)
  const rem = totalH - baseH * count
  for (let i = 0; i < rem; i++) heights[i]++   // distribute remainder to top rooms

  let cy = y
  for (let i = 0; i < count; i++) {
    const h = heights[i]
    if (h < 6) break
    place({ name: 'Bedroom' + (startIdx + i), x, y: cy, w, h })
    cy += h
  }
}

// ── AUTO EXTRA ROOM FILLER ──────────────────────────────────────────────────
// Scan every cell above startY; collect contiguous uncovered rectangles and
// place ExtraRoom if large enough (min 6×6)
function fillLeftover(rooms, W, H, startY, place) {
  // Build occupied grid
  const occ = Array.from({ length: H }, () => new Uint8Array(W))
  for (const r of rooms) {
    for (let ry = r.y; ry < r.y + r.h; ry++)
      for (let rx = r.x; rx < r.x + r.w; rx++)
        if (ry >= 0 && ry < H && rx >= 0 && rx < W) occ[ry][rx] = 1
  }

  let extraIdx = 1
  // Greedy scan: top-left first
  for (let row = startY; row < H; row++) {
    for (let col = 0; col < W; col++) {
      if (occ[row][col]) continue
      // Find largest rectangle starting at (col, row)
      let maxW = 0
      for (let c = col; c < W && !occ[row][c]; c++) maxW++
      let maxH = 0
      outer: for (let r2 = row; r2 < H; r2++) {
        for (let c = col; c < col + maxW; c++) {
          if (occ[r2][c]) break outer
        }
        maxH++
      }
      if (maxW >= 6 && maxH >= 6) {
        const name = extraIdx === 1 ? 'ExtraRoom' : 'ExtraRoom' + extraIdx
        extraIdx++
        // Mark cells occupied
        for (let ry = row; ry < row + maxH; ry++)
          for (let rx = col; rx < col + maxW; rx++)
            occ[ry][rx] = 1
        rooms.push({ name, x: col, y: row, w: maxW, h: maxH })
      }
    }
  }
}

module.exports = placeRooms