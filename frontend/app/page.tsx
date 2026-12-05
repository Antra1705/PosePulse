import Link from "next/link";
import BackendStatus from "../components/BackendStatus";
import Logo from "../components/Logo";
import SiteNav from "../components/SiteNav";
import Scene3D from "../components/landing/Scene3D";
import { Github, Linkedin, Mail } from "../components/Icons";

const REPO = "https://github.com/Antra1705/PosePulse";

/** One scroll scene per exercise; the 3D coach acts each one out. */
const EXERCISES = [
  {
    id: "squat",
    n: "02",
    name: "Squats",
    title: <>Depth you can <em>trust.</em></>,
    lead: "A rep only counts once your knee passes 100°. Stop short and the coach tells you.",
    metric: "Knee angle",
    status: "Depth",
    checks: ["Knee depth", "Back angle", "Lockout"],
  },
  {
    id: "pushup",
    n: "03",
    name: "Push-ups",
    title: <>One straight line, <em>rep after rep.</em></>,
    lead: "Elbow depth for the count, hips checked against your shoulders and ankles for sag.",
    metric: "Elbow angle",
    status: "Body",
    checks: ["Elbow angle", "Alignment", "Hip sag"],
  },
  {
    id: "curl",
    n: "04",
    name: "Biceps curls",
    title: <>No swinging <em>allowed.</em></>,
    lead: "Full range from straight arm to top squeeze, with elbow drift and torso swing flagged.",
    metric: "Elbow angle",
    status: "Range",
    checks: ["Elbow angle", "Torso swing", "Elbow drift"],
  },
  {
    id: "press",
    n: "05",
    name: "Shoulder press",
    title: <>Full lockout, <em>every time.</em></>,
    lead: "Counted from the rack position to arms straight overhead, with back arch watched the whole way.",
    metric: "Elbow angle",
    status: "Extension",
    checks: ["Extension", "Back arch", "Elbow path"],
  },
  {
    id: "lunge",
    n: "06",
    name: "Lunges",
    title: <>Low, steady, <em>balanced.</em></>,
    lead: "Front-knee depth for the count and your torso kept stacked over your hips.",
    metric: "Front knee",
    status: "Depth",
    checks: ["Front knee", "Torso angle", "Balance"],
  },
];

const SCENES = [
  { id: "top", label: "Intro" },
  { id: "track", label: "Tracking" },
  ...EXERCISES.map((e) => ({ id: e.id, label: e.name })),
  { id: "coach", label: "Coaching" },
  { id: "start", label: "Get started" },
];

const STACK = ["Next.js", "FastAPI", "MediaPipe", "OpenCV", "Groq · Llama 3.3", "gTTS", "SQLite", "three.js"];

/** Each point leads with the figure behind it, scoreboard style. */
const PERF = [
  {
    value: "1",
    unit: "KB / frame",
    title: "Landmarks, not video, come back",
    desc: "The server returns about 1 KB of joint data per frame. The skeleton is drawn in your browser over your own camera feed.",
  },
  {
    value: "1",
    unit: "frame in flight",
    title: "Adaptive frame rate",
    desc: "The next frame is sent only after the previous one is analysed, so latency adapts to the connection instead of piling up.",
  },
  {
    value: "0",
    unit: "waits on voice",
    title: "Coaching never blocks tracking",
    desc: "Voice cues are generated in the background while rep counting keeps running at full speed.",
  },
];

const FAQ = [
  {
    q: "Do I need any special hardware?",
    a: "No. Any laptop webcam or phone camera works. Stand far enough back that your whole body is in frame, in reasonably even light.",
  },
  {
    q: "Is my video stored anywhere?",
    a: "No. Frames are streamed to the vision server, analysed in memory and discarded immediately. Only rep counts, sets and timings are saved against your username.",
  },
  {
    q: "Why does the first start take a moment?",
    a: "The demo backend runs on a free tier that sleeps when idle. This page pings it as soon as you arrive, so it is usually warm by the time you press start.",
  },
  {
    q: "Which exercises are supported?",
    a: "Squats, push-ups, dumbbell biceps curls, shoulder press and lunges. Each has its own detector with exercise-specific form checks.",
  },
  {
    q: "Can I run it myself?",
    a: "Yes. The project is open source: a Next.js frontend and a FastAPI backend. Clone the repo, add a Groq API key for the voice coach, and run both with two commands.",
  },
];

export default function LandingPage() {
  return (
    <>
      <SiteNav />

      {/* Mouse shortcut only: the top nav already links every section. */}
      <div className="rail" data-rail aria-hidden="true">
        {SCENES.map(({ id, label }) => (
          <a key={id} href={`#${id}`} title={label} tabIndex={-1} />
        ))}
      </div>

      <main id="main" className="scroll-root" data-scroll-root>
        <Scene3D />

        <section className="scene scene--hero" data-scene="hero" id="top">
          <div className="scene-card">
            <BackendStatus />
            <h1>
              A coach that sees <em>every rep.</em>
            </h1>
            <p className="lead">
              Real-time form coaching, powered by computer vision. PosePulse tracks your body
              through your webcam, counts your reps and tells you out loud what to fix, mid-set.
            </p>
            <div className="cta-row">
              <Link href="/coach" className="btn btn--primary btn--lg">
                Start a workout
              </Link>
              <a href="#track" className="btn btn--ghost btn--lg">
                How it works
              </a>
            </div>
            <ul className="hero-stats" aria-label="Key facts">
              <li><strong>33</strong><span>landmarks per frame</span></li>
              <li><strong>5</strong><span>exercises</span></li>
              <li><strong>0</strong><span>installs</span></li>
            </ul>
          </div>
        </section>

        <section className="scene" data-scene="track" id="track">
          <div className="scene-card">
            <span className="eyebrow"><b>01</b> Tracking</span>
            <h2>
              33 points. <em>Every frame.</em>
            </h2>
            <p className="lead">
              Your camera feed becomes a skeleton in milliseconds. Joint angles are measured live,
              and video never leaves the analysis step: only the skeleton comes back to your screen.
            </p>
          </div>
        </section>

        {EXERCISES.map((ex) => (
          <section key={ex.id} className="scene" data-scene={ex.id} id={ex.id}>
            <div className="scene-card">
              <span className="eyebrow">
                <b>{ex.n}</b> {ex.name}
              </span>
              <h2>{ex.title}</h2>
              <p className="lead">{ex.lead}</p>
              <div className="readout">
                <div>
                  <small>{ex.metric}</small>
                  <b data-angle>0°</b>
                </div>
                <div>
                  <small>{ex.status}</small>
                  <span className="readout-status" data-status data-tone="base">Ready</span>
                </div>
              </div>
              <ul className="chips" aria-label={`${ex.name} form checks`}>
                {ex.checks.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          </section>
        ))}

        <section className="scene" data-scene="coach" id="coach">
          <div className="scene-card">
            <span className="eyebrow"><b>07</b> Coaching</span>
            <h2>
              Hear the fix <em>mid-set.</em>
            </h2>
            <p className="lead">
              When your form slips, the coach speaks a short, specific cue. Fix it, and it tells you
              that too.
            </p>
            <div className="bubble" data-bubble data-tone="bad">
              <span className="wave" aria-hidden="true">
                <i /><i /><i /><i />
              </span>
              <p data-bubble-text>Chest up, you&apos;re leaning forward.</p>
            </div>
          </div>
        </section>

        <section className="scene scene--final" data-scene="final" id="start">
          <div className="scene-card">
            <span className="eyebrow">Ready when you are</span>
            <h2>
              Your next set, <em>coached.</em>
            </h2>
            <p className="lead">
              Open the coach, allow your camera, and get your first correction within the first rep.
            </p>
            <div className="cta-row">
              <Link href="/coach" className="btn btn--primary btn--lg">
                Start a workout
              </Link>
              <a href={REPO} target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--lg">
                <Github size={16} /> View source
              </a>
            </div>
          </div>
        </section>

        {/* Regular page content scrolls up over the 3D stage. */}
        <div className="after" data-after>
          <section className="after-section" id="speed" aria-labelledby="speed-title">
            <div className="after-intro" data-reveal>
              <span className="eyebrow">Fast by design</span>
              <h2 id="speed-title">Built to feel instant, even on a free server.</h2>
              <p className="lead">
                One rule shaped the pipeline: nothing heavy sits between your movement and the
                feedback.
              </p>
            </div>
            <ul className="perf-list" data-reveal>
              {PERF.map(({ value, unit, title, desc }) => (
                <li key={title} className="panel perf-item">
                  <span className="perf-stat">
                    <b>{value}</b>
                    <small>{unit}</small>
                  </span>
                  <div>
                    <h3>{title}</h3>
                    <p>{desc}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="after-section stack" aria-label="Built with" data-reveal>
            <span className="eyebrow">Built with</span>
            <ul className="chips chips--lg">
              {STACK.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </section>

          <section className="after-section" id="faq" aria-labelledby="faq-title">
            <div className="after-intro" data-reveal>
              <span className="eyebrow">FAQ</span>
              <h2 id="faq-title">Questions, answered.</h2>
            </div>
            <div className="faq-list" data-reveal>
              {FAQ.map((item) => (
                <details key={item.q} className="faq-item">
                  <summary>
                    <span>{item.q}</span>
                    <span className="faq-plus" aria-hidden="true" />
                  </summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </section>

          <footer className="footer" data-reveal>
            <div className="footer-top">
              <div className="footer-brand">
                <Logo />
                <p>Real-time AI gym coach. Built by a human, backed by data.</p>
                <p className="footer-open">
                  Open to opportunities in ML engineering, computer vision and AI product roles.
                </p>
              </div>
              <div className="footer-col">
                <span>Product</span>
                <a href="#track">How it works</a>
                <a href="#squat">Exercises</a>
                <a href="#coach">Coaching</a>
                <a href="#faq">FAQ</a>
              </div>
              <div className="footer-col">
                <span>Connect</span>
                <a href="https://www.linkedin.com/in/antra-dev/" target="_blank" rel="noopener noreferrer">
                  <Linkedin size={15} /> LinkedIn
                </a>
                <a href="https://github.com/Antra1705" target="_blank" rel="noopener noreferrer">
                  <Github size={15} /> GitHub
                </a>
                <a href="mailto:antra.1705@gmail.com">
                  <Mail size={15} /> Email
                </a>
              </div>
            </div>
            <div className="footer-bottom">
              <span>© {new Date().getFullYear()} PosePulse</span>
              <Link href="/coach">Open the coach</Link>
            </div>
          </footer>
        </div>
      </main>
    </>
  );
}
