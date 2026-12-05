import Link from "next/link";

/**
 * The mark is a "P" drawn as a camera lens on a stand: the ring is what the
 * coach sees, the dot in the middle is the joint it is tracking.
 */
export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg className="logo-mark" viewBox="0 0 32 32" width={size} height={size} fill="none" aria-hidden="true">
      <path d="M8.5 29.5V12" stroke="var(--accent)" strokeWidth="4.4" strokeLinecap="round" />
      <circle cx="16" cy="12" r="7.5" stroke="var(--accent)" strokeWidth="4.4" />
      <circle cx="16" cy="12" r="2.7" fill="var(--buff)" />
    </svg>
  );
}

export default function Logo({ href = "/", size = 26 }: { href?: string; size?: number }) {
  return (
    <Link href={href} className="logo" aria-label="PosePulse home">
      <LogoMark size={size} />
      <span className="logo-word">
        Pose<span>Pulse</span>
      </span>
    </Link>
  );
}
