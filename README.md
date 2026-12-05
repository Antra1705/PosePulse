# PosePulse — Real-time AI Gym Coach

Computer vision that watches every rep through your webcam, counts it, and
tells you out loud what to fix.

**Live:** <https://pose-pulse-five.vercel.app> · **API:** <https://posepulse.onrender.com/api/health>

> The API runs on Render's free tier and sleeps when idle. The landing page
> wakes it on load; the first visit after a quiet spell can take 30–60 s.

- **Frontend:** Next.js 16 (App Router, React Compiler) — landing page + live coach UI, deployed on Vercel
- **Backend:** FastAPI + WebSockets, deployed on Render
- **Vision:** MediaPipe Pose Landmarker (33 landmarks / frame)
- **Coach voice:** Groq (Llama 3.3 70B) + gTTS
- **Storage:** SQLite (`data.db`)

## How the live loop works

```
browser                                  server
───────                                  ──────
webcam → <video> (mirrored)
  └─ downscale to ≤480px, JPEG q0.6 ──►  decode → MediaPipe → exercise detector
                                          └─ {landmarks, metrics, progress} ──► draw skeleton on <canvas>
                                          └─ coach cue (LLM + TTS) in background ──► play audio
```

Three things keep it fast on cheap hosting:

1. **Only landmarks come back** (~1 KB JSON), never an annotated JPEG. The
   skeleton is drawn client-side over the local camera feed, so video never
   round-trips.
2. **Ack-based backpressure.** The browser sends the next frame only after the
   previous one is analysed, so latency adapts to the server instead of
   queueing up.
3. **Nothing blocks the event loop.** Inference runs in a worker thread and
   LLM/TTS calls run as background tasks, so a spoken cue never stalls
   tracking.

The frontend also pings `/api/health` as soon as the landing page loads, which
wakes a sleeping free-tier instance before the user reaches the coach.

## Pages

| Route | What it is |
| --- | --- |
| `/` | Landing page: a 3D coach that acts out each exercise as you scroll, then FAQ |
| `/coach` | The app: sign in with a name, pick a plan, train with the camera on |

## Design

Palette: Marigold `#E59D2C`, Buff `#F3D58D`, Pearl `#EBDDC5`, Police Blue
`#2E4365`, Citrine Brown `#8A3B08`, plus green / red for form status only.
Barlow Condensed (uppercase, italic accents) for headings, numbers and
buttons, Barlow for text. The logo is a "P" drawn as a camera lens with a
tracked joint at its centre. Flat buttons, no glows, gradient text or divider
lines. All tokens live at the top of
`frontend/app/globals.css`.

The landing page's 3D coach is three.js (`frontend/lib/scene3d.ts`), loaded
after the page is interactive. It drives any Mixamo-rigged character, in
T-pose or A-pose. To replace the stand-in (Michelle, from the three.js
examples): download a character from [mixamo.com](https://www.mixamo.com)
in T-pose, convert it to `.glb` (for example with Blender's glTF export),
put it in `frontend/public/models/`, and set
`NEXT_PUBLIC_COACH_MODEL_URL=/models/<file>.glb`.

## Setup

```bash
# Backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # add your GROQ_API_KEY (optional — voice coach)

# Frontend
cd frontend
npm install
cp .env.example .env.local      # NEXT_PUBLIC_API_URL=http://localhost:8000
```

## Run

```bash
# Terminal 1 — API (port 8000)
source .venv/bin/activate
python main.py

# Terminal 2 — Next.js (port 3000)
cd frontend
npm run dev
```

Open <http://localhost:3000>, then **Try it live** → `/coach`.

## Tests

```bash
python -m unittest discover -s tests -t .
```

Detector, set-tracking and coach tests need only the standard library. The
API and WebSocket tests also need the backend requirements and are skipped
without them.

## Deploy

**Backend (Render):** `render.yaml` is a ready-made Blueprint. Set
`GROQ_API_KEY` in the dashboard. The free plan sleeps after 15 min idle; the
frontend handles the wake-up, but for an always-warm demo either upgrade the
plan or point an uptime monitor at `/api/health` every 10 minutes.

**Frontend (Vercel):** import `frontend/` as the root directory, set
`NEXT_PUBLIC_API_URL=https://posepulse.onrender.com` and
`NEXT_PUBLIC_SITE_URL=https://pose-pulse-five.vercel.app`. Every push to
`main` redeploys both services.

> The WebSocket protocol changed in this version (landmarks instead of
> images). Deploy backend and frontend together.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Liveness + model warm-up status (used for wake-up) |
| GET | `/api/exercises` | Supported exercises |
| POST | `/api/login` | `{username}` → `{user_id, username}` |
| GET | `/api/users/{id}/history` | Daily per-exercise summary |
| POST | `/api/coach/event` | One-off coach line (`workout_started`, `workout_completed`) |
| WS | `/ws/workout?user_id&exercise&sets&reps` | Frame in → `pose` / `coach` messages out |

WebSocket messages (server → client):

```jsonc
{ "type": "ready" }
{ "type": "pose", "seq": 12, "landmarks": [[x, y, visibility], …33] | null,
  "metrics": { "reps": 3, "knee_angle": 94, "depth_status": "GOOD DEPTH", "pose_detected": true },
  "progress": { "total_reps": 3, "current_set_reps": 3, "reps_per_set": 10, "sets_completed": 0, "target_sets": 3, "workout_complete": false },
  "infer_ms": 38 }
{ "type": "coach", "text": "Chest up, drive through your heels.", "audio": "<base64 mp3>" }
{ "type": "error", "message": "Bad frame" }
```

## Exercises

Squats · Push-ups · Biceps Curls (Dumbbell) · Shoulder Press · Lunges
