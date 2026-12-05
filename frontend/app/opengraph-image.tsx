import { ImageResponse } from "next/og";

export const alt = "PosePulse: Real-time AI Gym Coach";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#0B1220",
          color: "#EBDDC5",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 600 }}>
          <svg width="44" height="44" viewBox="0 0 32 32" fill="none">
            <path d="M8.5 29.5V12" stroke="#E59D2C" strokeWidth="4.4" strokeLinecap="round" />
            <circle cx="16" cy="12" r="7.5" stroke="#E59D2C" strokeWidth="4.4" />
            <circle cx="16" cy="12" r="2.7" fill="#F3D58D" />
          </svg>
          <span style={{ display: "flex", fontWeight: 800, letterSpacing: 1 }}>
            POSE<span style={{ color: "#E59D2C" }}>PULSE</span>
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 980 }}>
          <div style={{ display: "flex", flexWrap: "wrap", fontSize: 84, fontWeight: 800, lineHeight: 1.02, letterSpacing: -3 }}>
            A coach that sees&nbsp;<span style={{ color: "#E59D2C" }}>every rep.</span>
          </div>
          <div style={{ fontSize: 28, color: "#B3A893" }}>
            Counts your reps. Speaks a correction the moment your form slips.
          </div>
        </div>

        <div style={{ display: "flex", gap: 14, fontSize: 20, color: "#F3D58D" }}>
          <span style={{ padding: "10px 18px", border: "1px solid rgba(235,221,197,0.18)", borderRadius: 999 }}>33 landmarks / frame</span>
          <span style={{ padding: "10px 18px", border: "1px solid rgba(235,221,197,0.18)", borderRadius: 999 }}>5 exercises</span>
          <span style={{ padding: "10px 18px", border: "1px solid rgba(235,221,197,0.18)", borderRadius: 999 }}>Runs in your browser</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
