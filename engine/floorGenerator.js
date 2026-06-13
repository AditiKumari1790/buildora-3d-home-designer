const placeRooms     = require('./rooms')
const addDoors       = require('./doors')
const validateLayout = require('./validation')

// FIX #14: Added floor name to error context for better debugging
function generateFloor(grid, floorData, openSides, previousFloor, stairPosition, floorIndex) {
  if (!grid || typeof grid.cellSize !== 'number') {
    throw new Error('Invalid grid')
  }
  
  let result
  try {
    // Pass floorIndex to placeRooms for proper ground floor detection
    result = placeRooms(grid, floorData, openSides, previousFloor, stairPosition, floorIndex)
  } catch (err) {
    // FIX #14: Include floor name in error message
    throw new Error(`placeRooms failed on ${floorData.name} floor: ${err.message}`)
  }
  
  if (!result || !Array.isArray(result.rooms)) {
    throw new Error(`Invalid output from placeRooms on ${floorData.name} floor`)
  }
  
  let { rooms, doors } = result
  if (!Array.isArray(doors)) doors = []
  
  try {
    // FIX #6: validateLayout now logs warnings automatically
    validateLayout(rooms)
  } catch (err) {
    throw new Error(`Invalid layout on ${floorData.name} floor: ${err.message}`)
  }
  
  try {
    addDoors(rooms, doors, grid, openSides)
  } catch (err) {
    console.warn(`Door placement warning on ${floorData.name}:`, err.message)
    doors = []
  }
  
  const roomsWithUnits = rooms.map(room => {
    if (typeof room.w !== 'number' || typeof room.h !== 'number') {
      throw new Error(`Invalid room dimensions for ${room.name} on ${floorData.name} floor`)
    }
    const breadth = room.w * grid.cellSize
    const length  = room.h * grid.cellSize
    const area    = breadth * length
    return { ...room, breadth, length, area }
  })
  
  return { 
    name: floorData.name, 
    rooms: roomsWithUnits, 
    doors,
    // Store requested rooms for scoring
    requestedRooms: floorData.rooms
  }
}

module.exports = generateFloor