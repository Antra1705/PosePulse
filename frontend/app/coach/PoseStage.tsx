"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import type { Progress } from "../../lib/api";
import type { PoseSnapshot, StreamStats, StreamStatus } from "./useWorkoutStream";
import { Spinner, Stop, Volume, VolumeOff, Waveform } from "../../components/Icons";

export type BodyGroup = "torso" | "arms" | "legs";
export type Tone = "good" | "bad" | "neutral";

/** Same topology as the backend's POSE_CONNECTIONS, split by body part so
 * each part can be coloured by the form check that covers it. */
const CONNECTIONS: [number, number, BodyGroup][] = [
  [11, 12, "torso"], [11, 23, "torso"], [12, 24, "torso"], [23, 24, "torso"],
  [11, 13, "arms"], [13, 15, "arms"], [12, 14, "arms"], [14, 16, "arms"],
  [23, 25, "legs"], [24, 26, "legs"], [25, 27, "legs"], [26, 28, "legs"],
  [27, 29, "legs"], [28, 30, "legs"], [29, 31, "legs"], [30, 32, "legs"], [27, 31, "legs"], [28, 32, "legs"],
];
const GROUPS: BodyGroup[] = ["torso", "arms", "legs"];

const MIN_VIS = 0.5;
/** Skeleton fades out if the server goes quiet for longer than this. */
const STALE_MS = 1200;
/** Head, then one of each pair: shoulders, hips, ankles. Side-on is fine. */
const FRAME_CHECK: number[][] = [[0], [11, 12], [23, 24], [27, 28]];

type Phase = "framing" | "count" | "go" | "done";

export interface HudItem {
  label: string;
  value: string;
  tone: Tone;
  isText: boolean;
}

interface Props {
  videoRef: RefObject<HTMLVideoElement | null>;
  poseRef: RefObject<PoseSnapshot>;
  status: StreamStatus;
  poseDetected: boolean | null;
  stats: StreamStats;
  exercise: string;
  progress: Progress;
  hud: HudItem[];
  groupTones: Partial<Record<BodyGroup, Tone>>;
  caption: string | null;
  muted: boolean;
  soundBlocked: boolean;
  onToggleMute: () => void;
  onEnableSound: () => void;
  onEnd: () => void;
}

function inFrame(pts: PoseSnapshot["landmarks"]) {
  if (!pts) return false;
  const ok = (i: number) => {
    const p = pts[i];
    return !!p && p[2] >= MIN_VIS && p[0] > 0.01 && p[0] < 0.99 && p[1] > 0.01 && p[1] < 0.99;
  };
  return FRAME_CHECK.every((alts) => alts.some(ok));
}

export default function PoseStage({
  videoRef,
  poseRef,
  status,
  poseDetected,
  stats,
  exercise,
  progress,
  hud,
  groupTones,
  caption,
  muted,
  soundBlocked,
  onToggleMute,
  onEnableSound,
  onEnd,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const tonesRef = useRef(groupTones);
  const framedRef = useRef(false);
  const [framed, setFramed] = useState(false);
  const [phase, setPhase] = useState<Phase>("framing");
  const [count, setCount] = useState(3);

  useEffect(() => {
    tonesRef.current = groupTones;
  }, [groupTones]);

  // Draw loop: reads the latest landmarks from a ref so React never
  // re-renders per frame.
  useEffect(() => {
    let raf = 0;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const video = videoRef.current;
    if (!canvas || !wrap || !video) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const styles = getComputedStyle(document.documentElement);
    const color = {
      neutral: styles.getPropertyValue("--buff").trim() || "#F3D58D",
      good: styles.getPropertyValue("--good").trim() || "#8FD694",
      bad: styles.getPropertyValue("--bad").trim() || "#F06A4A",
      joint: styles.getPropertyValue("--pearl").trim() || "#EBDDC5",
    };

    const draw = () => {
      raf = requestAnimationFrame(draw);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = wrap.clientWidth;
      const ch = wrap.clientHeight;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);

      const snap = poseRef.current;
      const age = performance.now() - snap.at;
      const fresh = !!snap.landmarks && age < STALE_MS;
      const nowFramed = fresh && inFrame(snap.landmarks);
      if (nowFramed !== framedRef.current) {
        framedRef.current = nowFramed;
        setFramed(nowFramed);
      }

      if (!snap.landmarks || age > STALE_MS * 2) return;

      // The <video> is object-fit: contain inside the wrap. Map normalised
      // coords onto the rendered video rectangle.
      const vw = video.videoWidth || 4;
      const vh = video.videoHeight || 3;
      const scale = Math.min(cw / vw, ch / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      const ox = (cw - dw) / 2;
      const oy = (ch - dh) / 2;

      const alpha = age > STALE_MS ? Math.max(0, 1 - (age - STALE_MS) / STALE_MS) : 1;
      const lw = Math.max(3, dw / 160);
      const r = Math.max(3.5, dw / 140);
      const pts = snap.landmarks;
      const tones = tonesRef.current;

      ctx.globalAlpha = alpha;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = lw;

      for (const g of GROUPS) {
        ctx.strokeStyle = color[tones[g] ?? "neutral"];
        ctx.beginPath();
        for (const [a, b, group] of CONNECTIONS) {
          if (group !== g) continue;
          const pa = pts[a];
          const pb = pts[b];
          if (!pa || !pb || pa[2] < MIN_VIS || pb[2] < MIN_VIS) continue;
          ctx.moveTo(ox + pa[0] * dw, oy + pa[1] * dh);
          ctx.lineTo(ox + pb[0] * dw, oy + pb[1] * dh);
        }
        ctx.stroke();
      }

      // joints (skip face landmarks 1‥10 for a cleaner look)
      ctx.fillStyle = color.joint;
      ctx.strokeStyle = "rgba(11,18,32,0.85)";
      ctx.lineWidth = Math.max(1.5, lw * 0.5);
      for (let i = 0; i < pts.length; i++) {
        if (i > 0 && i <= 10) continue;
        const p = pts[i];
        if (!p || p[2] < MIN_VIS) continue;
        ctx.beginPath();
        ctx.arc(ox + p[0] * dw, oy + p[1] * dh, i === 0 ? r * 1.5 : r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [videoRef, poseRef]);

  const isLive = status === "live";

  // Get-ready flow: wait until the whole body is in frame, then 3-2-1-Go.
  useEffect(() => {
    if (!isLive || phase === "done") return;
    let id: number;
    if (phase === "go") {
      id = window.setTimeout(() => setPhase("done"), 800);
    } else if (!framed) {
      if (phase !== "count") return;
      // stepped out mid-countdown: start over once back in frame
      id = window.setTimeout(() => {
        setPhase("framing");
        setCount(3);
      }, 400);
    } else if (phase === "framing") {
      id = window.setTimeout(() => {
        setCount(3);
        setPhase("count");
      }, 600);
    } else {
      id = window.setTimeout(() => (count > 1 ? setCount(count - 1) : setPhase("go")), 1000);
    }
    return () => window.clearTimeout(id);
  }, [isLive, framed, phase, count]);

  const setNumber = Math.min(progress.sets_completed + 1, progress.target_sets);
  const ready = phase === "done" || phase === "go";

  return (
    <div className="workout" role="region" aria-label="Live workout">
      <div className="workout-video" ref={wrapRef}>
        <video ref={videoRef} playsInline muted autoPlay aria-label="Your camera" />
        <canvas ref={canvasRef} aria-hidden="true" />
      </div>

      <header className="workout-bar">
        <div className="workout-title">
          <span className={`pill pill--${isLive ? "live" : "warn"}`}>
            <span className="dot" aria-hidden="true" />
            {isLive ? "Live" : status === "connecting" ? "Connecting" : "Camera"}
          </span>
          <strong>{exercise}</strong>
          <span className="workout-set">
            Set {setNumber} of {progress.target_sets}
          </span>
        </div>

        <div className="workout-actions">
          {isLive && stats.rtt > 0 && (
            <span className="workout-stats" aria-label="Stream statistics">
              {stats.fps} fps · {stats.rtt} ms
            </span>
          )}
          <button
            type="button"
            className="icon-btn icon-btn--glass"
            onClick={onToggleMute}
            aria-pressed={muted}
            aria-label={muted ? "Unmute coach" : "Mute coach"}
            title={muted ? "Unmute coach" : "Mute coach"}
          >
            {muted ? <VolumeOff size={20} /> : <Volume size={20} />}
          </button>
          <button type="button" className="btn btn--danger" onClick={onEnd}>
            <Stop size={16} /> End
          </button>
        </div>
      </header>

      {soundBlocked && !muted && (
        <button type="button" className="sound-prompt" onClick={onEnableSound}>
          <Volume size={18} /> Tap to enable sound
        </button>
      )}

      {/* centre: start-up, framing and countdown */}
      {status === "camera" && (
        <div className="workout-center" role="status">
          <Spinner size={26} />
          <strong>Starting camera</strong>
          <span>Allow camera access when your browser asks.</span>
        </div>
      )}
      {status === "connecting" && (
        <div className="workout-center" role="status">
          <Spinner size={26} />
          <strong>Connecting to the coach</strong>
          <span>Loading the pose model. The first start can take a few seconds.</span>
        </div>
      )}
      {isLive && phase === "framing" && (
        <div className="workout-center workout-center--frame" role="status">
          <span className="frame-guide" aria-hidden="true" />
          <strong>Step back until you&apos;re in frame</strong>
          <span>Head to feet visible. Side-on works best for squats, push-ups and lunges.</span>
        </div>
      )}
      {isLive && (phase === "count" || phase === "go") && (
        <div className="countdown" role="status" aria-live="assertive" key={phase === "go" ? "go" : count}>
          {phase === "go" ? "Go" : count}
        </div>
      )}
      {isLive && phase === "done" && poseDetected === false && (
        <div className="workout-center" role="status">
          <strong>We lost you</strong>
          <span>Step back so your whole body is in frame.</span>
        </div>
      )}

      {/* bottom: reps, caption, form checks */}
      <div className="workout-bottom">
        <div className="rep-count" aria-live="polite">
          <span className="label">Reps</span>
          <div className="rep-count-row">
            <strong key={progress.total_reps} className={ready ? "bump" : ""}>
              {progress.current_set_reps}
            </strong>
            <span>/ {progress.reps_per_set}</span>
          </div>
          <div className="set-dots" aria-label={`${progress.sets_completed} of ${progress.target_sets} sets done`}>
            {Array.from({ length: Math.min(progress.target_sets, 12) }, (_, i) => (
              <i key={i} className={i < progress.sets_completed ? "on" : i === progress.sets_completed ? "now" : ""} />
            ))}
          </div>
        </div>

        <div className="caption-slot">
          {caption && (
            <p className="caption" key={caption} role="status" aria-live="polite">
              <Waveform size={18} />
              <span>{caption}</span>
            </p>
          )}
        </div>

        <dl className="form-checks">
          {hud.map((h) => (
            <div key={h.label} data-tone={h.tone}>
              <dt>{h.label}</dt>
              <dd className={h.isText ? "is-text" : ""}>{h.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
