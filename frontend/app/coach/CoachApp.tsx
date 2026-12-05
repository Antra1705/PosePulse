"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  type CoachMessage,
  type HistoryRow,
  type User,
  clearSession,
  fetchHistory,
  loadSession,
  sendCoachEvent,
} from "../../lib/api";
import { Logout, Play, Retry, Spinner, Volume, VolumeOff } from "../../components/Icons";
import Logo from "../../components/Logo";
import LoginWall from "./LoginWall";
import PoseStage, { type BodyGroup, type HudItem, type Tone } from "./PoseStage";
import { useCoachAudio } from "./useCoachAudio";
import { EMPTY_PROGRESS, useWorkoutStream } from "./useWorkoutStream";

const EXERCISES = [
  { id: "Squats", label: "Squats", hint: "Side-on" },
  { id: "Push-ups", label: "Push-ups", hint: "Side-on" },
  { id: "Biceps Curls (Dumbbell)", label: "Biceps curls", hint: "Facing camera" },
  { id: "Shoulder Press", label: "Shoulder press", hint: "Facing camera" },
  { id: "Lunges", label: "Lunges", hint: "Side-on" },
] as const;

type Exercise = (typeof EXERCISES)[number]["id"];

interface MetricField {
  key: string;
  label: string;
  suffix?: string;
  /** body parts this check covers: they turn green / red on the skeleton */
  groups?: BodyGroup[];
}

const METRIC_LABELS: Record<Exercise, MetricField[]> = {
  Squats: [
    { key: "knee_angle", label: "Knee angle", suffix: "°" },
    { key: "back_angle", label: "Back angle", suffix: "°" },
    { key: "depth_status", label: "Depth", groups: ["legs"] },
  ],
  "Push-ups": [
    { key: "elbow_angle", label: "Elbow angle", suffix: "°" },
    { key: "body_alignment", label: "Alignment", groups: ["torso", "legs"] },
    { key: "hip_status", label: "Hips", groups: ["torso"] },
  ],
  "Biceps Curls (Dumbbell)": [
    { key: "elbow_angle", label: "Elbow angle", suffix: "°" },
    { key: "shoulder_status", label: "Elbow position", groups: ["arms"] },
    { key: "swing_status", label: "Swing", groups: ["torso"] },
  ],
  "Shoulder Press": [
    { key: "elbow_angle", label: "Elbow angle", suffix: "°" },
    { key: "extension_status", label: "Extension", groups: ["arms"] },
    { key: "back_arch_status", label: "Back arch", groups: ["torso"] },
  ],
  Lunges: [
    { key: "front_knee_angle", label: "Front knee", suffix: "°" },
    { key: "torso_angle", label: "Torso angle", suffix: "°" },
    { key: "balance_status", label: "Balance", groups: ["legs", "torso"] },
  ],
};

const GOOD = new Set([
  "GOOD DEPTH", "Straight", "LEVEL", "STABLE", "NO SWING", "FULL EXTENSION", "Neutral", "BALANCED",
]);
const BAD = new Set([
  "TOO HIGH", "Poor Form", "SAGGING", "PIKED UP", "ELBOW DRIFTING", "SWINGING", "Excessive Arch", "OFF BALANCE",
]);

function tone(value: unknown): Tone {
  if (typeof value !== "string") return "neutral";
  if (GOOD.has(value)) return "good";
  if (BAD.has(value)) return "bad";
  return "neutral";
}

function prettyStatus(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

function formatSeconds(total: number) {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m ? `${m}m ${s}s` : `${s}s`;
}

function formatDate(date: string) {
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return date;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function subscribeNoop() {
  return () => {};
}

function clampCount(value: string, delta: number) {
  const n = Math.floor(Number(value));
  const base = Number.isFinite(n) ? n : 1;
  return String(Math.min(50, Math.max(1, base + delta)));
}

function Stepper({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="stepper">
        <button type="button" aria-label={`Fewer ${label.toLowerCase()}`} onClick={() => onChange(clampCount(value, -1))}>
          −
        </button>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={1}
          max={50}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button type="button" aria-label={`More ${label.toLowerCase()}`} onClick={() => onChange(clampCount(value, 1))}>
          +
        </button>
      </div>
    </div>
  );
}

export default function CoachApp() {
  const hydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  const [user, setUser] = useState<User | null>(() =>
    typeof window === "undefined" ? null : loadSession(),
  );
  const [exercise, setExercise] = useState<Exercise>("Squats");
  const [sets, setSets] = useState("3");
  const [reps, setReps] = useState("10");
  const [planError, setPlanError] = useState<string | null>(null);
  const [coach, setCoach] = useState<CoachMessage | null>(null);
  const [history, setHistory] = useState<HistoryRow[] | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [lastSummary, setLastSummary] = useState<{
    exercise: string;
    reps: number;
    sets: number;
    seconds: number;
  } | null>(null);

  const audio = useCoachAudio();
  const playAudio = audio.play;
  const startedAtRef = useRef<number>(0);

  const onCoach = useCallback(
    (msg: CoachMessage) => {
      if (msg.text) setCoach(msg);
      void playAudio(msg.audio);
    },
    [playAudio],
  );

  const stream = useWorkoutStream({ onCoach });
  const { status, progress, metrics } = stream;

  const active = status === "camera" || status === "connecting" || status === "live";

  const refreshHistory = useCallback(async (userId: number) => {
    setHistoryLoading(true);
    const rows = await fetchHistory(userId);
    setHistory(rows);
    setHistoryLoading(false);
  }, []);

  // Initial history load for the signed-in user (state is set in the
  // promise callback, never synchronously in the effect body).
  useEffect(() => {
    if (!user) return;

    let cancelled = false;
    fetchHistory(user.user_id).then((rows) => {
      if (!cancelled) setHistory(rows);
    });

    return () => {
      cancelled = true;
    };
  }, [user]);

  // Auto-finish when the server says the plan is complete.
  useEffect(() => {
    if (progress.workout_complete && status === "live") {
      void endWorkout();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress.workout_complete, status]);

  // Esc ends the workout, like closing a fullscreen player.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") void endWorkout();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  function handleLogout() {
    stream.stop("idle");
    clearSession();
    setUser(null);
    setHistory(null);
    setCoach(null);
    setLastSummary(null);
  }

  async function startWorkout() {
    if (!user) return;

    // Must run inside the click: lets cues play later on iOS.
    audio.unlock();

    const nextSets = Math.floor(Number(sets));
    const nextReps = Math.floor(Number(reps));

    if (!Number.isFinite(nextSets) || nextSets < 1 || nextSets > 50) {
      setPlanError("Sets must be between 1 and 50.");
      return;
    }

    if (!Number.isFinite(nextReps) || nextReps < 1 || nextReps > 50) {
      setPlanError("Reps per set must be between 1 and 50.");
      return;
    }

    setPlanError(null);
    setCoach(null);
    setLastSummary(null);
    startedAtRef.current = Date.now();

    const ok = await stream.start(user, exercise, nextSets, nextReps);
    if (!ok) return;

    const intro = await sendCoachEvent("workout_started", exercise);
    if (intro.text) setCoach(intro);
    void playAudio(intro.audio);
  }

  async function endWorkout() {
    const snapshot = { ...progress };
    const seconds = Math.max(0, Math.round((Date.now() - startedAtRef.current) / 1000));
    const currentExercise = exercise;

    stream.stop("ended");

    setLastSummary({
      exercise: currentExercise,
      reps: snapshot.total_reps,
      sets: snapshot.sets_completed,
      seconds,
    });

    if (user) {
      // The closing line always comes over HTTP: the stream is already
      // closed, so a cue pushed over the socket would never arrive.
      const outro = await sendCoachEvent("workout_completed", currentExercise);
      if (outro.text) setCoach(outro);
      void playAudio(outro.audio);
      await refreshHistory(user.user_id);
    }
  }

  if (!hydrated) {
    return (
      <div className="page-loading" role="status">
        <Spinner size={22} />
        <span>Loading session…</span>
      </div>
    );
  }

  if (!user) {
    return <LoginWall onLogin={setUser} />;
  }

  const fields = METRIC_LABELS[exercise];
  const hud: HudItem[] = fields.map((f) => {
    const raw = metrics[f.key];
    const isText = typeof raw === "string";
    return {
      label: f.label,
      value: raw == null ? "…" : isText ? prettyStatus(String(raw)) : `${raw}${f.suffix ?? ""}`,
      tone: tone(raw),
      isText,
    };
  });

  // Colour each body part by the checks that cover it; a failing check wins.
  const groupTones: Partial<Record<BodyGroup, Tone>> = {};
  fields.forEach((f, i) => {
    for (const g of f.groups ?? []) {
      const t = hud[i].tone;
      if (t === "bad" || (t === "good" && groupTones[g] !== "bad")) groupTones[g] = t;
    }
  });

  return (
    <div className="app">
      <header className="app-bar">
        <Logo />
        <div className="app-bar-right">
          <button
            type="button"
            className="icon-btn"
            onClick={audio.toggleMute}
            aria-pressed={audio.muted}
            aria-label={audio.muted ? "Unmute coach" : "Mute coach"}
            title={audio.muted ? "Unmute coach" : "Mute coach"}
          >
            {audio.muted ? <VolumeOff size={20} /> : <Volume size={20} />}
          </button>
          <span className="user-chip">
            <span className="user-avatar" aria-hidden="true">
              {user.username.charAt(0).toUpperCase()}
            </span>
            {user.username}
          </span>
          <button type="button" className="icon-btn" onClick={handleLogout} aria-label="Log out" title="Log out">
            <Logout size={20} />
          </button>
        </div>
      </header>

      <main id="main" className="app-main">
        {stream.error && !active && (
          <div className="alert" role="alert">
            <div>
              <strong>The workout stopped.</strong>
              <p>{stream.error}</p>
            </div>
            <button type="button" className="btn btn--primary" onClick={() => void startWorkout()}>
              <Retry size={16} /> Retry
            </button>
          </div>
        )}

        {lastSummary && !active && (
          <section className="summary" aria-label="Last workout summary">
            <div className="summary-head">
              <span className="eyebrow">Workout complete</span>
              <h2>{lastSummary.exercise}</h2>
              {coach?.text && <p className="summary-quote">“{coach.text}”</p>}
            </div>
            <dl className="summary-stats">
              <div>
                <dt>Reps</dt>
                <dd>{lastSummary.reps}</dd>
              </div>
              <div>
                <dt>Sets</dt>
                <dd>{lastSummary.sets}</dd>
              </div>
              <div>
                <dt>Time</dt>
                <dd>{formatSeconds(lastSummary.seconds)}</dd>
              </div>
            </dl>
          </section>
        )}

        <div className="setup">
          <section className="panel plan" aria-labelledby="plan-title">
            <span className="eyebrow">Live coach</span>
            <h1 id="plan-title">
              Plan your <em>set.</em>
            </h1>

            <fieldset className="exercise-pick">
              <legend>Exercise</legend>
              {EXERCISES.map((ex) => (
                <label key={ex.id} className="exercise-option">
                  <input
                    type="radio"
                    name="exercise"
                    value={ex.id}
                    checked={exercise === ex.id}
                    onChange={() => setExercise(ex.id)}
                  />
                  <span className="exercise-name">{ex.label}</span>
                  <span className="exercise-hint">{ex.hint}</span>
                </label>
              ))}
            </fieldset>

            <div className="field-row">
              <Stepper
                id="sets"
                label="Sets"
                value={sets}
                onChange={(v) => {
                  setSets(v);
                  setPlanError(null);
                }}
              />
              <Stepper
                id="reps"
                label="Reps per set"
                value={reps}
                onChange={(v) => {
                  setReps(v);
                  setPlanError(null);
                }}
              />
            </div>

            {planError && (
              <p className="field-error" role="alert">
                {planError}
              </p>
            )}

            <button type="button" className="btn btn--primary btn--lg btn--block" onClick={() => void startWorkout()}>
              <Play size={18} /> Start workout
            </button>

            <ul className="tips">
              <li>
                <strong>Framing</strong> Stand 2 to 3 m back so your head and feet are both visible. The
                countdown starts once they are.
              </li>
              <li>
                <strong>Sound</strong> Turn your volume up to hear the coach. You can mute it any time.
              </li>
              <li>
                <strong>Privacy</strong> Video is analysed live and never stored.
              </li>
            </ul>
          </section>

          <section className="panel history" aria-labelledby="history-title">
            <div className="history-head">
              <h2 id="history-title">Workout history</h2>
              {historyLoading && <span>Refreshing…</span>}
            </div>

            {history === null ? (
              <p className="history-empty">Loading your history…</p>
            ) : history.length === 0 ? (
              <p className="history-empty">No workouts yet. Finish a set and it will show up here.</p>
            ) : (
              <div className="table-wrap">
                <table className="history-table">
                  <thead>
                    <tr>
                      <th scope="col">Exercise</th>
                      <th scope="col">Date</th>
                      <th scope="col" className="num">Reps</th>
                      <th scope="col" className="num">Sets</th>
                      <th scope="col" className="num">Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((row, i) => (
                      <tr key={`${row.exercise}-${row.date}-${i}`}>
                        <td>{row.exercise}</td>
                        <td>{formatDate(row.date)}</td>
                        <td className="num">{row.reps}</td>
                        <td className="num">{row.sets}</td>
                        <td className="num">{formatSeconds(row.time)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <Link href="/" className="history-back">
              Back to home
            </Link>
          </section>
        </div>
      </main>

      {active && (
        <PoseStage
          videoRef={stream.videoRef}
          poseRef={stream.poseRef}
          status={status}
          poseDetected={stream.poseDetected}
          stats={stream.stats}
          exercise={EXERCISES.find((e) => e.id === exercise)?.label ?? exercise}
          progress={progress}
          hud={hud}
          groupTones={groupTones}
          caption={coach?.text ?? null}
          muted={audio.muted}
          soundBlocked={audio.blocked}
          onToggleMute={audio.toggleMute}
          onEnableSound={audio.enable}
          onEnd={() => void endWorkout()}
        />
      )}
    </div>
  );
}

export { EMPTY_PROGRESS };
