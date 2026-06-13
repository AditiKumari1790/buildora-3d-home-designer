# Buildora Layout Engine

Buildora Layout Engine is an intelligent house layout generation system that automatically creates floor plans based on user-defined dimensions and room requirements.

The engine generates structured floor layouts, room placements, door positioning, and data suitable for 2D and 3D visualization.

---

## Features

- Automatic room placement
- Multi-floor layout generation
- Grid-based layout engine
- Door placement and validation
- Layout scoring and optimization
- Dimension-aware room generation
- JSON-based output structure
- Three.js compatible rendering data

---

## Project Architecture

User Input
    ↓
Layout Generator
    ↓
Room Placement Engine
    ↓
Door Generation Engine
    ↓
Validation & Optimization
    ↓
JSON Layout Output
    ↓
2D / 3D Visualization

---

## Tech Stack

- JavaScript
- Node.js
- Express.js
- Three.js
- HTML/CSS

---

## Folder Structure

engine/
├── floorGenerator.js
├── rooms.js
├── doors.js
├── grid.js

public/
├── viewer
├── assets

server.js

---

## Example Output

```json
{
  "floors": [
    {
      "rooms": [
        {
          "name": "Bedroom",
          "x": 2,
          "y": 3,
          "w": 4,
          "h": 5
        }
      ]
    }
  ]
}
