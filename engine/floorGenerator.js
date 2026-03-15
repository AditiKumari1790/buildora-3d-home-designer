/**
 * engine/floorGenerator.js
 *
 * Orchestrates the full pipeline for one floor:
 *
 *   calculateZones (with bedroom count so private zone is sized correctly)
 *       ↓
 *   placeRooms  →  { rooms[], doors[] }
 *       ↓
 *   validateLayout
 *       ↓
 *   addDoors (geometry-derived physical door positions)
 *       ↓
 *   attach real-world dimensions (breadth, length, area)
 *       ↓
 *   return Floor
 */

const calculateZones = require('./zones')
const placeRooms     = require('./rooms')
const addDoors       = require('./doors')
const validateLayout = require('./validation')

/**
 * @param {import('./grid').Grid}        grid
 * @param {import('./zones').FloorInput} floorData
 * @param {import('./rooms').OpenSides}  openSides
 * @param {Floor|null}                   previousFloor
 * @param {string}                       stairPosition
 * @returns {Floor}
 */
function generateFloor(grid, floorData, openSides, previousFloor, stairPosition) {

  const bedroomCount = floorData.rooms.bedroom || 0

  // Zones are sized to guarantee enough private depth for all bedrooms
  const zones = calculateZones(grid, floorData.name, bedroomCount)

  const { rooms, doors } = placeRooms(
    grid, zones, floorData, openSides, previousFloor, stairPosition
  )

  validateLayout(rooms)

  addDoors(rooms, doors, grid, openSides)

  const roomsWithUnits = rooms.map(room => ({
    ...room,
    breadth: room.w * grid.cellSize,
    length:  room.h * grid.cellSize,
    area:    room.w * room.h * grid.cellSize * grid.cellSize
  }))

  return {
    name:  floorData.name,
    rooms: roomsWithUnits,
    doors
  }
}

module.exports = generateFloor

/**
 * @typedef {Object} FloorInput
 * @property {string} name
 * @property {{ living?: boolean, kitchen?: boolean, bedroom?: number, bathroom?: number, balcony?: number }} rooms
 *
 * @typedef {Object} Floor
 * @property {string}  name
 * @property {import('./rooms').Room[]} rooms
 * @property {import('./rooms').Door[]} doors
 */