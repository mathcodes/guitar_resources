import Link from "next/link";
import { ToolIcon } from "@/components/ToolIcon";
import { LegacyHashRedirect } from "@/components/LegacyHashRedirect";
import { ALL_TOOLS } from "@/lib/tools";

export default function Home() {
  return (
    <>
      <LegacyHashRedirect />
      <main className="wrap">
        <section className="hero">
          <p className="eyebrow">Guitar · Bass · Ukulele · Theory</p>
          <h1>
            Guitar <span className="grad">Resources</span>
          </h1>
          <p className="lede">Interactive tools for learning the neck and the theory behind it. Pick one below or from the Tools menu.</p>
        </section>

        <section className="tool-grid" aria-label="Tools">
          {ALL_TOOLS.map((t) => (
            <Link key={t.href} href={t.href} className="card tool-card">
              <span className="ti-icon"><ToolIcon icon={t.icon} size={22} /></span>
              <span className="tag">{t.group}</span>
              <h3>{t.name}</h3>
              <p>{t.blurb}</p>
            </Link>
          ))}
          <div className="card tool-card soon" aria-hidden>
            <span className="tag">Coming soon</span>
            <h3>More resources</h3>
            <p>Chord library, metronome, ear training and more.</p>
          </div>
        </section>
      </main>
      <footer className="wrap footer">
        <span>Built by mathcodes · part of the App Hub.</span>
        <span className="keys"><kbd>T</kbd> theme</span>
      </footer>
    </>
  );
}
