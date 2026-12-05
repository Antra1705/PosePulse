"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const MUTE_KEY = "posepulse_muted";

type AudioCtor = typeof AudioContext;

function audioCtor(): AudioCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return w.AudioContext ?? w.webkitAudioContext;
}

function loadMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Resolve `ctx.resume()` but never wait on it forever (blocked contexts can hang). */
async function tryResume(ctx: AudioContext) {
  if (ctx.state === "running") return true;
  await Promise.race([ctx.resume().catch(() => undefined), new Promise((r) => setTimeout(r, 300))]);
  return (ctx.state as string) === "running";
}

/**
 * Plays the coach's spoken cues.
 *
 * Mobile browsers (iOS Safari in particular) only allow sound that starts from
 * a tap. Coaching cues arrive later over the socket, so `unlock()` must be
 * called inside the Start button's click handler: it starts one Web Audio
 * context that every later cue plays through. If sound is still blocked,
 * `blocked` turns true and `enable()` (wired to a "Tap to enable sound"
 * button) retries from a tap and plays the cue that was missed.
 */
export function useCoachAudio() {
  const ctxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const pendingRef = useRef<string | null>(null);
  const [muted, setMuted] = useState<boolean>(() => (typeof window === "undefined" ? false : loadMuted()));
  const mutedRef = useRef(muted);
  const [blocked, setBlocked] = useState(false);

  const context = useCallback(() => {
    if (ctxRef.current) return ctxRef.current;
    const Ctor = audioCtor();
    if (!Ctor) return null;

    // iOS: play through the silent switch, like a media app.
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = "playback";

    const ctx = new Ctor();
    const gain = ctx.createGain();
    gain.gain.value = mutedRef.current ? 0 : 1;
    gain.connect(ctx.destination);
    ctxRef.current = ctx;
    gainRef.current = gain;
    return ctx;
  }, []);

  /** Call from a tap / click handler. */
  const unlock = useCallback(() => {
    const ctx = context();
    if (!ctx) return;
    void ctx.resume();
    // A one-sample silent buffer started inside the gesture unlocks iOS.
    const src = ctx.createBufferSource();
    src.buffer = ctx.createBuffer(1, 1, 22050);
    src.connect(ctx.destination);
    src.start(0);
  }, [context]);

  const play = useCallback(
    async (audio: string | null | undefined) => {
      if (!audio || mutedRef.current) return;
      const ctx = context();
      const gain = gainRef.current;
      if (!ctx || !gain) return;

      if (!(await tryResume(ctx))) {
        pendingRef.current = audio;
        setBlocked(true);
        return;
      }

      let buffer: AudioBuffer;
      try {
        const bytes = Uint8Array.from(atob(audio), (c) => c.charCodeAt(0));
        buffer = await ctx.decodeAudioData(bytes.buffer);
      } catch {
        return;
      }

      try {
        sourceRef.current?.stop();
      } catch {
        // already finished
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(gain);
      src.start();
      sourceRef.current = src;
      setBlocked(false);
    },
    [context],
  );

  /** "Tap to enable sound": unlock from this tap and replay the missed cue. */
  const enable = useCallback(() => {
    unlock();
    setBlocked(false);
    const missed = pendingRef.current;
    pendingRef.current = null;
    if (missed) void play(missed);
  }, [play, unlock]);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    try {
      localStorage.setItem(MUTE_KEY, next ? "1" : "0");
    } catch {
      // private mode
    }
    if (gainRef.current) gainRef.current.gain.value = next ? 0 : 1;
    if (next) {
      pendingRef.current = null;
      setBlocked(false);
    } else {
      unlock(); // un-muting is a tap: a good moment to unlock too
    }
  }, [unlock]);

  useEffect(
    () => () => {
      void ctxRef.current?.close();
      ctxRef.current = null;
    },
    [],
  );

  return { play, unlock, enable, toggleMute, muted, blocked };
}
