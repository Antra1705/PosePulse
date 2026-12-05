"use client";

import { useEffect, useRef } from "react";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * Each scene's text card is sticky. Without help, a card that reaches the end
 * of its section slides up while the next one arrives right under it, and the
 * two blocks of text stack. So the cards run as a strict relay: a card fades
 * out before it lets go, and the next card only starts to fade in once the
 * previous one is fully gone, whatever the card heights or screen size.
 *
 * The same pass drives `--exit` (0 → 1) on <html> as the regular page
 * content rises, which fades and settles the 3D stage instead of letting the
 * content slide over a still-visible figure.
 *
 * Runs independently of WebGL, so the page still reads well without 3D.
 */
function crossfadeCards(root: HTMLElement) {
  const sections = [...root.querySelectorAll<HTMLElement>("[data-scene]")];
  const after = root.querySelector<HTMLElement>("[data-after]");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let raf = 0;

  const update = () => {
    raf = 0;
    if (document.documentElement.classList.contains("scene-debug")) return;
    const vh = innerHeight;
    // px scrolled since the previous card finished fading out (negative: not yet)
    let prevGone = Infinity;

    sections.forEach((section, i) => {
      const card = section.querySelector<HTMLElement>(".scene-card");
      if (!card) return;

      const r = section.getBoundingClientRect();
      const h = card.offsetHeight;
      const stickyTop = parseFloat(getComputedStyle(card).top) || 0;
      // where the card stops being sticky and starts scrolling away
      const release = stickyTop + h;
      const window_ = Math.max(1, Math.min(vh * 0.3, r.height - h));

      const fadeIn = i === 0 ? 1 : clamp01(prevGone / (vh * 0.16));
      let fadeOut: number;
      if (i === 0) {
        // the hero simply fades as you scroll away from it
        fadeOut = clamp01(1 + r.top / (vh * 0.45));
        prevGone = -(r.top + vh * 0.45);
      } else {
        // gone exactly when the card would start to scroll away
        fadeOut = clamp01((r.bottom - release) / window_);
        prevGone = release - r.bottom;
      }
      const o = Math.min(fadeIn, fadeOut);

      const focused = card.contains(document.activeElement);
      const opacity = focused ? 1 : o;
      const shift = reduceMotion || focused ? 0 : fadeIn < 1 ? (1 - fadeIn) * 32 : -(1 - fadeOut) * 32;

      card.style.opacity = opacity.toFixed(3);
      card.style.transform = shift ? `translate3d(0, ${shift.toFixed(1)}px, 0)` : "";
      card.style.pointerEvents = opacity < 0.2 ? "none" : "";
    });

    if (after) {
      // 0 while the content is below the fold, 1 once it reaches mid-screen
      const exit = clamp01((vh * 1.02 - after.getBoundingClientRect().top) / (vh * 0.45));
      document.documentElement.style.setProperty("--exit", exit.toFixed(3));
    }
  };

  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(update);
  };

  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", schedule);
  root.addEventListener("focusin", schedule);
  update();

  return () => {
    cancelAnimationFrame(raf);
    removeEventListener("scroll", schedule);
    removeEventListener("resize", schedule);
    root.removeEventListener("focusin", schedule);
    document.documentElement.style.removeProperty("--exit");
  };
}

/** Fade-up for the regular content below the 3D scenes, once per element. */
function revealOnScroll(root: HTMLElement) {
  const items = [...root.querySelectorAll<HTMLElement>("[data-reveal]")];
  if (!("IntersectionObserver" in window) || !items.length) return () => {};
  root.classList.add("reveal-ready");
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("revealed");
        io.unobserve(e.target);
      }
    },
    { rootMargin: "0px 0px -12% 0px" },
  );
  items.forEach((el) => io.observe(el));
  return () => io.disconnect();
}

/**
 * Fixed full-screen canvas behind the landing page. three.js and the
 * character are loaded only after the page is interactive, so the text
 * renders immediately and the 3D coach fades in.
 */
export default function Scene3D() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = canvas?.closest<HTMLElement>("[data-scroll-root]");
    if (!canvas || !root) return;

    const stopFades = crossfadeCards(root);
    const stopReveal = revealOnScroll(root);
    let cleanup: (() => void) | undefined;
    let cancelled = false;

    import("../../lib/scene3d")
      .then(({ mountScene }) => {
        if (!cancelled) cleanup = mountScene(canvas, root);
      })
      .catch((err) => {
        console.error("3D coach failed to load", err);
        root.querySelector<HTMLElement>("[data-loading]")?.setAttribute("data-state", "error");
      });

    return () => {
      cancelled = true;
      stopFades();
      stopReveal();
      cleanup?.();
    };
  }, []);

  return (
    <>
      <canvas ref={canvasRef} className="stage-canvas" aria-hidden="true" />
      <div className="stage-loading" data-loading aria-hidden="true">
        Loading coach…
      </div>
      <div className="stage-tag" data-tag aria-hidden="true" />
    </>
  );
}
