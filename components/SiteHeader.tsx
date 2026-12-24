"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { toggleTheme } from "@/lib/theme";
import { TOOL_GROUPS } from "@/lib/tools";
import { ToolIcon } from "./ToolIcon";

const isTyping = () => /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName ?? "");

function ToolsMenu() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  // Close on route change.
  useEffect(() => setOpen(false), [pathname]);

  // Close on outside click / Escape; arrow keys move between items.
  useEffect(() => {
    if (!open) return;
    const items = () => Array.from(wrap.current?.querySelectorAll<HTMLAnchorElement>("[role=menuitem]") ?? []);
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const list = items();
        const i = list.indexOf(document.activeElement as HTMLAnchorElement);
        const next = e.key === "ArrowDown" ? (i + 1) % list.length : (i - 1 + list.length) % list.length;
        list[next]?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="tools" ref={wrap}>
      <button
        ref={btn}
        className="tools-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            setOpen(true);
            requestAnimationFrame(() => wrap.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus());
          }
        }}
      >
        Tools
        <svg className="ic chev" viewBox="0 0 24 24" width="14" height="14" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={menuId}
            role="menu"
            className="tools-menu"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.2, 0.7, 0.2, 1] }}
          >
            {TOOL_GROUPS.map((g) => (
              <div key={g.label} className="tools-group" role="group" aria-label={g.label}>
                <div className="tools-group-label">{g.label}</div>
                {g.tools.map((t, i) => (
                  <motion.div key={t.href} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * i + 0.04 }}>
                    <Link
                      href={t.href}
                      role="menuitem"
                      className={`tools-item ${pathname === t.href ? "current" : ""}`}
                      aria-current={pathname === t.href ? "page" : undefined}
                    >
                      <span className="ti-icon"><ToolIcon icon={t.icon} /></span>
                      <span>
                        <b>{t.name}</b>
                        <small>{t.blurb}</small>
                      </span>
                    </Link>
                  </motion.div>
                ))}
              </div>
            ))}
            <div className="tools-soon">More music and guitar resources coming soon.</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function SiteHeader() {
  // T toggles the theme on every page (as on the original site).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // defaultPrevented: a page (e.g. the synth, where T plays F♯) has claimed the key.
      if (e.defaultPrevented || isTyping() || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "t" || e.key === "T") toggleTheme();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <header className="topbar">
      <div className="wrap topbar-inner">
        <div className="top-left">
          <Link className="brand" href="/" aria-label="Guitar Resources home">
            <span className="brand-mark" aria-hidden><i /><i /><i /><i /></span>
            <span>Guitar Resources</span>
          </Link>
          <ToolsMenu />
        </div>
        <nav className="top-links">
          <a href="https://mathcodes.github.io/app-hub/" target="_blank" rel="noopener">App Hub</a>
          <button className="icon-btn" onClick={toggleTheme} aria-label="Toggle light/dark theme" title="Toggle theme (T)">
            <svg className="ic i-sun" viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
            <svg className="ic i-moon" viewBox="0 0 24 24" width="18" height="18"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
          </button>
        </nav>
      </div>
    </header>
  );
}
