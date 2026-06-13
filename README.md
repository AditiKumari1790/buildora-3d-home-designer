
# Layout Engine v2.0

Full-stack floor plan generator — Express API + wired frontend.

## Quick start

```bash
npm install
node server.js
```

Open http://localhost:3000

**Demo account:** `demo@layout.ai` / `password`

---

## Project structure

```
layout-engine/
├── server.js              ← Express API (all routes)
├── index.js               ← generateHouseLayout, scoreLayout, optimizeLayout
├── engine/
│   ├── grid.js            ← cell size + grid dimensions from plot ft
│   ├── zones.js           ← public / semi / private zone ratios per floor
│   ├── rooms.js           ← room placement algorithm (fixed)
│   ├── floorGenerator.js  ← orchestrates zones → rooms → doors (fixed)
│   ├── doors.js           ← bedroom/bathroom door assignment
│   └── validation.js      ← minimum dimension checks
├── public/
│   └── index.html         ← full frontend (wired to API)
└── package.json
```

---

## API endpoints

All layout and design routes require `Authorization: Bearer <token>`.

### Auth
| Method | Route | Body |
|--------|-------|------|
| POST | `/api/auth/register` | `{ name, email, password }` |
| POST | `/api/auth/login` | `{ email, password }` |
| GET  | `/api/auth/me` | — |

### Layout engine
| Method | Route | Body |
|--------|-------|------|
| POST | `/api/layouts/generate` | payload (see below) |
| POST | `/api/layouts/optimise` | payload (see below) |

**Payload:**
```json
{
  "plotWidth": 30,
  "plotHeight": 40,
  "stairPosition": "center",
  "openSides": { "front": true, "left": false, "right": false, "back": false },
  "floors": [
    { "name": "Ground", "rooms": { "living": 1, "kitchen": 1, "bedroom": 2, "bathroom": 1, "parking": 1 } },
    { "name": "First",  "rooms": { "bedroom": 3, "bathroom": 2, "balcony": 1 } }
  ]
}
```

`/generate` returns `{ layout, score }`.  
`/optimise` returns `{ variants: [{ layout, score, config }, ...] }` (top 3).

### Designs
| Method | Route | Notes |
|--------|-------|-------|
| GET    | `/api/designs?tag=Duplex&q=search` | list user's designs |
| POST   | `/api/designs` | `{ name, tag, plot, floors, score, layout }` |
| PATCH  | `/api/designs/:id` | `{ name, tag, score, layout }` |
| DELETE | `/api/designs/:id` | — |

### Health
```
GET /api/health
```



## Bug fixes applied

1. **`engine/floorGenerator.js`** — `placeRooms()` returns `{ rooms, doors }` but
   the original code passed the whole object to `addDoors(rooms, ...)`, causing
   `TypeError: rooms.find is not a function`. Fixed to destructure correctly.

2. **`engine/rooms.js`** — `corridorW` was hardcoded to `1`, which always failed
   the validation rule `MIN_CORRIDOR_WIDTH = 2`. Now scaled proportionally:
   `Math.max(2, Math.ceil(grid.cols * 0.12))`.

3. **`engine/floorGenerator.js`** — removed stray `console.log("ZONES:", ...)`.



## Production upgrades (when ready)

- Replace in-memory `Map` store with **PostgreSQL** (one table each: `users`, `designs`)
- Replace homemade token with **`jsonwebtoken`** (`npm i jsonwebtoken`)
- Move layout cache to **Redis** with proper TTL
- Add **`dotenv`** and set `JWT_SECRET` + `DATABASE_URL` in `.env`
- Lock `CORS_ORIGIN` to your frontend domain

# Buildora Layout Engine

Buildora Layout Engine is an intelligent house layout generation system that automatically creates floor plans based on user-defined dimensions and room requirements.

The engine generates structured floor layouts, room placements, door positioning, and data suitable for 2D and 3D visualization.



## Features

- Automatic room placement
- Multi-floor layout generation
- Grid-based layout engine
- Door placement and validation
- Layout scoring and optimization
- Dimension-aware room generation
- JSON-based output structure
- Three.js compatible rendering data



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



## Tech Stack

- JavaScript
- Node.js
- Express.js
- Three.js
- HTML/CSS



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

