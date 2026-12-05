# PosePulse: Real-time AI Gym Coach

Computer vision that watches every rep through your webcam, counts it, and
tells you out loud what to fix, mid-set. No hardware and no install: just a
browser and a camera.

**Live:** <https://pose-pulse-five.vercel.app> · **API:** <https://posepulse.onrender.com/api/health>

> The API runs on Render's free tier and sleeps when idle. The landing page
> wakes it on load, but the first visit after a quiet spell can take 30 to 60 s.

| Layer | Tech |
| --- | --- |
| Frontend | Next.js 16 (App Router, React Compiler), three.js, deployed on Vercel |
| Backend | FastAPI + WebSockets, deployed on Render |
| Vision | MediaPipe Pose Landmarker (33 landmarks per frame), OpenCV |
| Coach voice | Groq (Llama 3.3 70B) for the cue, gTTS for speech |
| Storage | SQLite (`data.db`) |

## What it does

1. **Sign in with a name.** No password. Workouts are saved against it.
2. **Pick an exercise, sets and reps.** Each exercise tells you which way to
   face the camera.
3. **Train.** The workout goes fullscreen. A framing check waits until your
   whole body is visible, then counts you in. Your skeleton is drawn over
   the camera feed and each body part turns green or red with your form.
   Reps and sets are large enough to read from across the room.
4. **Listen.** When your form slips, the coach speaks a short, specific cue,
   with a caption on screen. It can be muted, and the choice is remembered.
5. **Review.** A summary at the end, and a daily history per exercise.

## Exercises

| Exercise | Camera | Counts on | Form checks |
| --- | --- | --- | --- |
| Squats | Side-on | Knee angle past 100° | Depth, back angle |
| Push-ups | Side-on | Elbow angle | Body alignment, hip sag |
| Biceps curls (dumbbell) | Facing | Full elbow range | Elbow drift, torso swing |
| Shoulder press | Facing | Rack to full lockout | Extension, back arch |
| Lunges | Side-on | Front-knee depth | Torso angle, balance |

Each exercise has its own detector in `detectors/`, built on
`core/base_exercise.py`.

## How the live loop works

```
browser                                  server

webcam → <video> (mirrored)
  └ downscale to ≤480px, JPEG q0.6 ───►  decode → MediaPipe → exercise detector
                                          ├ {landmarks, metrics, progress} ───► draw skeleton on <canvas>
                                          └ coach cue (LLM + TTS) in background ───► play audio
```

Three things keep it fast on cheap hosting:

1. **Only landmarks come back** (about 1 KB of JSON), never an annotated
   image. The skeleton is drawn in the browser over the local camera feed,
   so video never makes a round trip.
2. **One frame in flight.** The browser sends the next frame only after the
   previous one is analysed, so latency adapts to the connection instead of
   queueing up.
3. **Nothing blocks tracking.** Inference runs in a worker thread and the
   LLM and TTS calls run as background tasks, so a spoken cue never stalls
   rep counting.

The landing page also pings `/api/health` as soon as it loads, which wakes a
sleeping free-tier instance before you reach the coach.

## Pages

| Route | What it is |
| --- | --- |
| `/` | Landing page: a 3D coach acts out each exercise as you scroll, with a live angle readout. Then how it stays fast, the stack and the FAQ |
| `/coach` | The app: sign in, pick a plan, train with the camera on, see your history |

## Design

- **Palette:** Marigold `#E59D2C`, Buff `#F3D58D`, Pearl `#EBDDC5`, Police
  Blue `#2E4365`, Citrine Brown `#8A3B08`. Green and red are used only for
  form status.
- **Type:** Barlow Condensed (uppercase, italic accents) for headings,
  numbers and buttons. Barlow for body text.
- **Logo:** a "P" drawn as a camera lens, with the tracked joint at its
  centre.
- **Rules:** flat buttons, no glows, no gradient text, no divider lines, no
  arrow icons.

All design tokens live at the top of `frontend/app/globals.css`.

### The 3D coach

The landing page's character is rendered with three.js
(`frontend/lib/scene3d.ts`), loaded after the page is interactive so the text
shows immediately. It drives any Mixamo-rigged character in T-pose or
A-pose, and the page still reads fine without WebGL.

To replace the stand-in character (Michelle, from the three.js examples):

1. Download a character from [mixamo.com](https://www.mixamo.com) in T-pose.
2. Convert it to `.glb`, for example with Blender's glTF export.
3. Put it in `frontend/public/models/`.
4. Set `NEXT_PUBLIC_COACH_MODEL_URL=/models/<file>.glb`.

Add `?scene=squat&t=0.5` to the landing URL to freeze one scene for
inspection. Scenes: `hero`, `track`, `squat`, `pushup`, `curl`, `press`,
`lunge`, `coach`, `final`.

## Project structure

```
main.py                  FastAPI app: REST endpoints + workout WebSocket
core/                    Base exercise class (joint angles, detector interface)
detectors/               One detector per exercise
services/vision/         MediaPipe pose analysis
services/tracking/       Sets, reps and workout session state
services/coaching/       LLM cue, text-to-speech, background voice pipeline
services/persistence/    SQLite storage
services/config/         Exercise list, metric fields, coach prompt
ml_models/               Pose Landmarker model file
tests/                   Backend tests
frontend/app/            Next.js routes: landing, /coach, 404, icon, OG image
frontend/components/     Nav, logo, icons, landing 3D wrapper
frontend/lib/            API client, three.js scene
```

## Setup

```bash
# Backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # add GROQ_API_KEY (optional, enables the voice coach)

# Frontend
cd frontend
npm install
echo "NEXT_PUBLIC_API_URL=http://localhost:8000" > .env.local
```

Without `.env.local` the frontend talks to the live API on Render.

## Run

```bash
# Terminal 1: API on port 8000
source .venv/bin/activate
python main.py

# Terminal 2: Next.js on port 3000
cd frontend
npm run dev
```

Open <http://localhost:3000> and press **Start a workout**.

## Tests

```bash
# Backend
python -m unittest discover -s tests -t .

# Frontend
cd frontend
npx tsc --noEmit && npm run lint && npm run build
```

The detector, set-tracking and coach tests need only the standard library.
The API and WebSocket tests also need the backend requirements, and are
skipped without them.

## Deploy

**Backend (Render):** `render.yaml` is a ready-made Blueprint. Set
`GROQ_API_KEY` in the dashboard. `FRONTEND_ORIGINS` defaults to `*`; set it
to your exact frontend URLs to lock CORS down. The free plan sleeps after
15 minutes idle. The frontend handles the wake-up, but for an always-warm
demo either upgrade the plan or point an uptime monitor at `/api/health`
every 10 minutes.

**Frontend (Vercel):** import `frontend/` as the root directory and set:

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | `https://posepulse.onrender.com` |
| `NEXT_PUBLIC_SITE_URL` | `https://pose-pulse-five.vercel.app` |
| `NEXT_PUBLIC_COACH_MODEL_URL` | Optional: a custom 3D character |

Every push to `main` redeploys both services.

> The WebSocket protocol sends landmarks, not images. Deploy the backend and
> frontend together.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Liveness and model warm-up status (used for wake-up) |
| GET | `/api/exercises` | Supported exercises |
| POST | `/api/login` | `{username}` → `{user_id, username}` |
| GET | `/api/users/{id}/history` | Daily per-exercise summary |
| POST | `/api/coach/event` | One-off coach line (`workout_started`, `workout_completed`) |
| WS | `/ws/workout?user_id&exercise&sets&reps` | Frames in, `pose` and `coach` messages out |

WebSocket messages, server to client:

```jsonc
{ "type": "ready" }
{ "type": "pose", "seq": 12, "landmarks": [[x, y, visibility], …33] | null,
  "metrics": { "reps": 3, "knee_angle": 94, "depth_status": "GOOD DEPTH", "pose_detected": true },
  "progress": { "total_reps": 3, "current_set_reps": 3, "reps_per_set": 10, "sets_completed": 0, "target_sets": 3, "workout_complete": false },
  "infer_ms": 38 }
{ "type": "coach", "text": "Chest up, drive through your heels.", "audio": "<base64 mp3>" }
{ "type": "error", "message": "Bad frame" }
```

## Privacy

Frames are analysed in memory and discarded immediately. Only rep counts,
sets and timings are saved, against the name you sign in with.
