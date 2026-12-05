import Link from "next/link";
import Logo from "../components/Logo";

export default function NotFound() {
  return (
    <>
      <main id="main" className="notfound">
        <Logo />
        <h1>404</h1>
        <p>That page isn&apos;t in frame. Head back home or jump straight into a workout.</p>
        <div className="cta-row">
          <Link href="/" className="btn btn--ghost">
            Back home
          </Link>
          <Link href="/coach" className="btn btn--primary">
            Open the coach
          </Link>
        </div>
      </main>
    </>
  );
}
