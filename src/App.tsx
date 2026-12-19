import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Check, Copy, Mail, Menu, X } from 'lucide-react';
import { ContactForm } from './components/ContactForm';
import {
  ARCHIVE_ITEMS,
  ArchiveCategory,
  ArchiveItem,
  CRAFT_BEATS,
  HERO_METRICS,
  PORTFOLIO_PROFILE
} from './data/portfolio';

declare global {
  interface Window {
    Lenis?: new (opts: {
      lerp?: number;
      smoothWheel?: boolean;
      wheelMultiplier?: number;
      anchors?: boolean;
    }) => {
      raf: (time: number) => void;
      scrollTo: (target: string | number, opts?: { duration?: number }) => void;
      stop: () => void;
      start: () => void;
      destroy?: () => void;
    };
  }
}

const CATEGORIES: ArchiveCategory[] = ['All', 'WordPress', 'WooCommerce', 'Experiments'];

function ExperimentVisual({
  kind,
  interactive = false
}: {
  kind: 'type-axis' | 'edge-cache';
  interactive?: boolean;
}) {
  const [stretch, setStretch] = useState(118);

  if (kind === 'type-axis') {
    return (
      <div className="relative flex h-full w-full flex-col justify-between bg-[#141413] p-5 text-[#e9e6e1]">
        <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.18em] text-[#9e9991]">
          <span>Archivo Variable Lab</span>
          <span className="tabular-nums text-[#ff5a1f]">{stretch}% wdth</span>
        </div>

        <div className="my-auto py-3">
          <div
            className="text-3xl font-black uppercase leading-[0.9] tracking-tight transition-all duration-150 sm:text-4xl"
            style={{ fontStretch: `${stretch}%` }}
          >
            GRID
            <br />
            SYSTEM
          </div>
          <div className="mt-3 h-px w-full bg-white/15" />
          <div className="mt-2 flex justify-between text-[11px] text-[#9e9991] tabular-nums">
            <span>wght 900</span>
            <span>62% — 125%</span>
          </div>
        </div>

        {interactive ? (
          <label
            className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-[#b7b2aa]"
            onClick={(e) => e.stopPropagation()}
          >
            <span>Axis</span>
            <input
              type="range"
              min={62}
              max={125}
              value={stretch}
              onChange={(e) => setStretch(Number(e.target.value))}
              className="h-1 flex-1 cursor-pointer accent-[#ff5a1f]"
              aria-label="Font stretch axis"
            />
          </label>
        ) : (
          <div className="flex items-center justify-between text-[11px] text-[#9e9991]">
            <span>CSS Fluid Clamp</span>
            <span className="text-[#ff5a1f]">0 Dependencies</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full flex-col justify-between bg-[#f4f3f1] p-5 text-[#0b0b0b]">
      <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.18em] text-[#6f6b65]">
        <span>Query Profiler</span>
        <span className="tabular-nums font-semibold text-[#ff5a1f]">48ms P95</span>
      </div>

      <div className="my-auto py-2">
        <svg viewBox="0 0 280 100" className="w-full overflow-visible" aria-hidden="true">
          <line x1="0" y1="88" x2="280" y2="88" stroke="rgba(11,11,11,0.14)" strokeWidth="1" />
          <line x1="0" y1="48" x2="280" y2="48" stroke="rgba(11,11,11,0.08)" strokeDasharray="3 3" strokeWidth="1" />
          <path
            d="M0,22 C45,24 72,38 110,64 C148,88 195,84 280,82"
            fill="none"
            stroke="#0b0b0b"
            strokeWidth="2"
          />
          <path
            d="M0,82 C55,80 120,76 180,74 C225,73 250,72 280,72"
            fill="none"
            stroke="#ff5a1f"
            strokeWidth="2.5"
          />
          <circle cx="110" cy="64" r="3.5" fill="#0b0b0b" />
          <circle cx="280" cy="72" r="4" fill="#ff5a1f" />
        </svg>
      </div>

      <div className="flex items-center justify-between border-t border-black/10 pt-2.5 text-[11px] text-[#6f6b65] tabular-nums">
        <span>WP_Query: 72 → 9</span>
        <span>98.4% Edge Hit</span>
      </div>
    </div>
  );
}

function ImageWithFallback({
  src,
  alt,
  title,
  className = ''
}: {
  src: string;
  alt: string;
  title: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center bg-[#dedad3] p-6 text-center ${className}`}
      >
        <span className="text-xs uppercase tracking-[0.2em] text-[#6f6b65]">Studio Visual</span>
        <span className="mt-2 font-display text-lg font-bold uppercase text-[#0b0b0b]">{title}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export default function App() {
  const [activeCategory, setActiveCategory] = useState<ArchiveCategory>('All');
  const [selectedItem, setSelectedItem] = useState<ArchiveItem | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [atFooter, setAtFooter] = useState(false);
  const [activeBeat, setActiveBeat] = useState(0);
  const [beatProgress, setBeatProgress] = useState(0);
  const [heroParallaxY, setHeroParallaxY] = useState(0);
  const [emailCopied, setEmailCopied] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);

  const craftSectionRef = useRef<HTMLElement | null>(null);
  const archiveSectionRef = useRef<HTMLElement | null>(null);
  const contactSectionRef = useRef<HTMLElement | null>(null);
  const lenisRef = useRef<InstanceType<NonNullable<Window['Lenis']>> | null>(null);

  const filteredItems = useMemo(() => {
    if (activeCategory === 'All') return ARCHIVE_ITEMS;
    return ARCHIVE_ITEMS.filter((item) => item.category === activeCategory);
  }, [activeCategory]);

  const scrollToTarget = useCallback((target: string | number) => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (lenisRef.current && !reduced) {
      lenisRef.current.scrollTo(target, { duration: 1.25 });
      return;
    }
    if (typeof target === 'number') {
      window.scrollTo({ top: target, behavior: reduced ? 'auto' : 'smooth' });
    } else {
      const el = document.querySelector(target);
      el?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    }
  }, []);

  // Smooth scrolling via Lenis + RAF loop for scroll states & pinned craft beats
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced && typeof window.Lenis === 'function') {
      lenisRef.current = new window.Lenis({
        lerp: 0.09,
        smoothWheel: true,
        wheelMultiplier: 1,
        anchors: true
      });
    }

    let rafId = 0;
    const onFrame = (time: number) => {
      lenisRef.current?.raf(time);

      const vh = window.innerHeight || 1;
      const y = window.scrollY;
      setScrolled(y > 60);

      if (!reduced && window.innerWidth > 820) {
        setHeroParallaxY(-Math.min(y, vh) * 0.08);
      } else {
        setHeroParallaxY(0);
      }

      if (craftSectionRef.current) {
        const rect = craftSectionRef.current.getBoundingClientRect();
        const span = Math.max(1, craftSectionRef.current.offsetHeight - vh);
        const p = Math.max(0, Math.min(1, -rect.top / span));
        setBeatProgress(p);
        setActiveBeat(p < 0.5 ? 0 : 1);
      }

      if (contactSectionRef.current) {
        const cRect = contactSectionRef.current.getBoundingClientRect();
        setAtFooter(cRect.top <= vh * 0.85);
      }

      rafId = requestAnimationFrame(onFrame);
    };

    rafId = requestAnimationFrame(onFrame);
    return () => {
      cancelAnimationFrame(rafId);
      lenisRef.current?.destroy?.();
      lenisRef.current = null;
    };
  }, []);

  // Pause Lenis while modal or mobile drawer is open
  useEffect(() => {
    if (!lenisRef.current) return;
    if (selectedItem || mobileMenuOpen) {
      lenisRef.current.stop();
    } else {
      lenisRef.current.start();
    }
  }, [selectedItem, mobileMenuOpen]);

  // Step through portfolio sections with Spacebar or bottom stepper button
  const stepNextSection = useCallback(() => {
    setSpacePressed(true);
    setTimeout(() => setSpacePressed(false), 140);

    const vh = window.innerHeight;
    const craftTop = craftSectionRef.current
      ? craftSectionRef.current.getBoundingClientRect().top + window.scrollY
      : 0;
    const archiveTop = archiveSectionRef.current
      ? archiveSectionRef.current.getBoundingClientRect().top + window.scrollY
      : 0;
    const contactTop = contactSectionRef.current
      ? contactSectionRef.current.getBoundingClientRect().top + window.scrollY
      : 0;

    const stops = [0, craftTop + vh * 0.05, craftTop + vh * 0.85, archiveTop - 40, contactTop];
    const current = window.scrollY;
    const next = stops.find((stop) => stop > current + 48) ?? 0;
    scrollToTarget(next);
  }, [scrollToTarget]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedItem) setSelectedItem(null);
        if (mobileMenuOpen) setMobileMenuOpen(false);
        return;
      }

      if (e.code === 'Space') {
        const tag = document.activeElement?.tagName ?? '';
        if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(tag)) return;
        if (selectedItem || mobileMenuOpen) return;
        e.preventDefault();
        stepNextSection();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedItem, mobileMenuOpen, stepNextSection]);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(PORTFOLIO_PROFILE.email);
      setEmailCopied(true);
      setTimeout(() => setEmailCopied(false), 2200);
    } catch {
      window.location.href = `mailto:${PORTFOLIO_PROFILE.email}`;
    }
  };

  return (
    <div id="top" className="relative min-h-screen bg-[#e9e6e1] text-[#0b0b0b]">
      {/* Subtle studio grain & vignette */}
      <div className="studio-vignette" aria-hidden="true" />
      <div className="studio-grain" aria-hidden="true" />

      {/* 3-Zone Top Bar Contract */}
      <header
        className={`fixed top-0 left-0 right-0 z-40 transition-colors duration-300 ${
          scrolled
            ? 'border-b border-black/10 bg-[#e9e6e1]/90 backdrop-blur-md'
            : 'bg-transparent'
        }`}
      >
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-5 py-3.5 sm:px-10 sm:py-4">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              scrollToTarget(0);
            }}
            className="font-brand text-2xl font-semibold tracking-tight text-[#0b0b0b] whitespace-nowrap shrink-0"
          >
            {PORTFOLIO_PROFILE.brand}
            <sup className="ml-0.5 text-[0.48em] align-super">®</sup>
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-8 text-sm font-medium text-[#0b0b0b]/75"
          >
            {[
              { label: 'Work', href: '#archive' },
              { label: 'Craft', href: '#craft' },
              { label: 'Archive', href: '#archive' },
              { label: 'Contact', href: '#contact' }
            ].map((item) => (
              <a
                key={item.label}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToTarget(item.href);
                }}
                className="relative py-1 whitespace-nowrap shrink-0 transition-colors hover:text-[#0b0b0b] after:absolute after:left-0 after:bottom-0 after:h-[1.5px] after:w-full after:origin-left after:scale-x-0 after:bg-[#ff5a1f] after:transition-transform after:duration-200 hover:after:scale-x-100"
              >
                {item.label}
              </a>
            ))}
          </nav>

          {/* Zone 3: 1 Primary CTA Action (plus mobile menu toggle) */}
          <div className="flex items-center gap-3 shrink-0">
            <a
              href={`mailto:${PORTFOLIO_PROFILE.email}`}
              className="hidden sm:inline-flex items-center gap-2 rounded-lg bg-[#0b0b0b] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#e9e6e1] whitespace-nowrap shrink-0 transition-colors duration-200 hover:bg-[#ff5a1f]"
            >
              <span>Get in Touch</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-black/15 bg-white/60 text-[#0b0b0b] backdrop-blur-sm md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Fullscreen Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-35 flex flex-col justify-center bg-[#e9e6e1]/95 px-6 backdrop-blur-lg md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div className="flex flex-col gap-5">
            {[
              { num: '01', label: 'Overview', href: '#top' },
              { num: '02', label: 'WordPress Craft', href: '#craft' },
              { num: '03', label: 'Experiments & Archive', href: '#archive' },
              { num: '04', label: 'Direct Email', href: '#contact' }
            ].map((item) => (
              <a
                key={item.num}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault();
                  setMobileMenuOpen(false);
                  scrollToTarget(item.href);
                }}
                className="flex items-baseline gap-4 font-display text-4xl font-black uppercase tracking-tight text-[#0b0b0b] active:text-[#ff5a1f]"
              >
                <span className="text-xs font-medium tracking-[0.2em] text-[#6f6b65] tabular-nums">
                  {item.num}
                </span>
                <span>{item.label}</span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main>
        {/* Section 1: Split-Screen Hero + Metrics Row */}
        <section className="mx-auto max-w-[1440px] px-5 pt-24 pb-12 sm:px-10 sm:pt-32 sm:pb-16">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Typographic Column */}
            <div className="flex flex-col justify-between lg:col-span-6">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-[#6f6b65]">
                  <span>Website Developer</span>
                  <span aria-hidden="true">·</span>
                  <span>WordPress Specialist</span>
                </div>

                <h1 className="mt-5 font-display text-[clamp(2.5rem,5.4vw,4.5rem)] font-black uppercase leading-[0.94] tracking-[-0.025em] text-[#0b0b0b] [text-wrap:balance]">
                  Custom WordPress
                  <br />
                  <span className="text-[#ff5a1f]">&amp;</span> Web Craft.
                </h1>

                <p className="mt-6 max-w-xl text-base leading-relaxed text-[#4f4b45] sm:text-lg">
                  Designing and engineering fast, bespoke WordPress block themes, WooCommerce storefronts, and interactive web experiences with zero builder bloat.
                </p>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-5 pt-4">
                <button
                  type="button"
                  onClick={() => scrollToTarget('#archive')}
                  className="inline-flex h-11 items-center gap-2.5 rounded-lg bg-[#0b0b0b] px-5 text-xs font-semibold uppercase tracking-wider text-[#e9e6e1] transition-colors duration-200 hover:bg-[#ff5a1f]"
                >
                  <span>Explore Archive</span>
                  <ArrowUpRight className="h-4 w-4" />
                </button>

                <a
                  href={`mailto:${PORTFOLIO_PROFILE.email}`}
                  className="inline-flex h-11 items-center gap-2 text-sm font-medium text-[#0b0b0b] underline decoration-black/25 underline-offset-4 transition-colors hover:text-[#ff5a1f] hover:decoration-[#ff5a1f]"
                >
                  <Mail className="h-4 w-4" />
                  <span>{PORTFOLIO_PROFILE.email}</span>
                </a>
              </div>
            </div>

            {/* Right Framed Studio Artwork Column */}
            <div className="lg:col-span-6">
              <div
                className="relative h-full min-h-[300px] overflow-hidden rounded-xl border border-black/10 bg-[#dad6cf] sm:min-h-[420px]"
                style={{
                  transform: heroParallaxY ? `translate3d(0, ${heroParallaxY.toFixed(1)}px, 0)` : undefined
                }}
              >
                <ImageWithFallback
                  src={PORTFOLIO_PROFILE.heroImage}
                  alt={PORTFOLIO_PROFILE.heroImageAlt}
                  title="Studio Workstation"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Full-Width Metrics Row Below Hero Split */}
          <div className="mt-10 grid grid-cols-2 gap-6 border-t border-b border-black/14 py-6 sm:mt-14 sm:grid-cols-4 sm:gap-8">
            {HERO_METRICS.map((metric) => (
              <div key={metric.label}>
                <div className="font-display text-2xl font-black tracking-tight text-[#0b0b0b] tabular-nums sm:text-3xl">
                  {metric.value}
                </div>
                <div className="mt-1 text-xs uppercase tracking-[0.14em] text-[#6f6b65]">
                  {metric.label}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 2: Pinned Two-Beat Craft Narrative */}
        <section
          id="craft"
          ref={craftSectionRef}
          className="relative border-b border-black/10 lg:h-[220svh]"
        >
          <div className="mx-auto max-w-[1440px] px-5 py-14 sm:px-10 lg:sticky lg:top-0 lg:flex lg:h-[100svh] lg:items-center lg:py-0">
            <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
              {/* Left Narrative Column */}
              <div className="lg:col-span-6">
                {/* Desktop Beat Switcher (interactive buttons + scroll sync) */}
                <div className="hidden lg:block">
                  <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-[0.2em] text-[#6f6b65] tabular-nums">
                    <span>{CRAFT_BEATS[activeBeat].index} / 02</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#ff5a1f]">{CRAFT_BEATS[activeBeat].highlight}</span>
                  </div>

                  <h2 className="mt-5 font-display text-4xl font-black uppercase leading-[0.95] tracking-tight text-[#0b0b0b] [text-wrap:balance] xl:text-5xl">
                    {CRAFT_BEATS[activeBeat].heading}
                  </h2>

                  <p className="mt-5 max-w-lg text-base leading-relaxed text-[#4f4b45]">
                    {CRAFT_BEATS[activeBeat].description}
                  </p>

                  <ul className="mt-6 space-y-2.5 border-t border-black/12 pt-5 text-sm text-[#0b0b0b]/85">
                    {CRAFT_BEATS[activeBeat].details.map((detail) => (
                      <li key={detail} className="flex items-center gap-2.5">
                        <span className="h-1.5 w-1.5 shrink-0 bg-[#ff5a1f]" aria-hidden="true" />
                        <span>{detail}</span>
                      </li>
                    ))}
                  </ul>

                  {/* Dual Progress Dashes */}
                  <div className="mt-8 flex items-center gap-3">
                    {CRAFT_BEATS.map((beat, idx) => {
                      const fill =
                        idx === 0
                          ? Math.min(1, Math.max(0, beatProgress * 2))
                          : Math.min(1, Math.max(0, (beatProgress - 0.5) * 2));
                      return (
                        <button
                          key={beat.id}
                          type="button"
                          onClick={() => {
                            if (!craftSectionRef.current) return;
                            const top =
                              craftSectionRef.current.getBoundingClientRect().top + window.scrollY;
                            const vh = window.innerHeight;
                            scrollToTarget(idx === 0 ? top + vh * 0.05 : top + vh * 0.85);
                          }}
                          aria-label={`Jump to craft step ${beat.index}`}
                          className="group py-2 text-left"
                        >
                          <div className="h-0.5 w-14 overflow-hidden bg-black/15">
                            <div
                              className="h-full bg-[#0b0b0b] transition-transform duration-150 origin-left"
                              style={{ transform: `scaleX(${fill})` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Mobile & Tablet Stacked Beats */}
                <div className="space-y-10 lg:hidden">
                  {CRAFT_BEATS.map((beat) => (
                    <article key={beat.id}>
                      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-[#6f6b65] tabular-nums">
                        <span>{beat.index} /</span>
                        <span className="text-[#ff5a1f]">{beat.highlight}</span>
                      </div>
                      <h2 className="mt-3 font-display text-3xl font-black uppercase leading-[0.95] tracking-tight text-[#0b0b0b]">
                        {beat.heading}
                      </h2>
                      <p className="mt-3 text-sm leading-relaxed text-[#4f4b45]">
                        {beat.description}
                      </p>
                      <ul className="mt-4 space-y-1.5 border-t border-black/12 pt-3 text-sm text-[#0b0b0b]/85">
                        {beat.details.map((detail) => (
                          <li key={detail} className="flex items-center gap-2">
                            <span className="h-1.5 w-1.5 shrink-0 bg-[#ff5a1f]" aria-hidden="true" />
                            <span>{detail}</span>
                          </li>
                        ))}
                      </ul>
                    </article>
                  ))}
                </div>
              </div>

              {/* Right Studio Still Life Frame */}
              <div className="lg:col-span-6">
                <div className="overflow-hidden rounded-xl border border-black/10 bg-[#dad6cf]">
                  <div className="aspect-[4/3] w-full overflow-hidden">
                    <ImageWithFallback
                      src={PORTFOLIO_PROFILE.craftImage}
                      alt={PORTFOLIO_PROFILE.craftImageAlt}
                      title="WordPress Architecture & Craft"
                      className="h-full w-full object-cover transition-transform duration-700"
                    />
                  </div>
                  <div className="flex items-center justify-between border-t border-black/10 bg-[#f4f3f1] px-4 py-3 text-xs text-[#6f6b65]">
                    <span>Studio Process · Modular Grids &amp; Clean Markup</span>
                    <span className="tabular-nums font-medium text-[#0b0b0b]">PHP 8.3 · React · WP</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Experiments & Creative Archive Gallery */}
        <section
          id="archive"
          ref={archiveSectionRef}
          className="bg-gradient-to-b from-[#e9e6e1] via-[#f1efec] to-[#f4f3f1] py-16 sm:py-24"
        >
          <div className="mx-auto max-w-[1440px] px-5 sm:px-10">
            <div className="flex flex-col justify-between gap-6 border-b border-black/14 pb-8 md:flex-row md:items-end">
              <div>
                <div className="text-xs font-medium uppercase tracking-[0.22em] text-[#6f6b65] tabular-nums">
                  03 / Selected Builds &amp; Lab
                </div>
                <h2 className="mt-3 font-display text-3xl font-black uppercase leading-[0.94] tracking-tight text-[#0b0b0b] sm:text-5xl [text-wrap:balance]">
                  Experiments &amp;
                  <br />
                  Creative Archive
                </h2>
              </div>

              {/* Functional Segmented Filter Controls */}
              <div
                role="tablist"
                aria-label="Filter archive by category"
                className="flex flex-wrap items-center gap-1.5 rounded-lg bg-black/[0.05] p-1"
              >
                {CATEGORIES.map((category) => {
                  const active = activeCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveCategory(category)}
                      className={`rounded-md px-3.5 py-2 text-xs font-semibold uppercase tracking-wider whitespace-nowrap transition-colors duration-150 ${
                        active
                          ? 'bg-[#0b0b0b] text-[#f4f3f1]'
                          : 'text-[#4f4b45] hover:text-[#0b0b0b]'
                      }`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bento / Archive Grid */}
            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filteredItems.map((item) => (
                <article
                  key={item.id}
                  className={`group flex flex-col overflow-hidden rounded-xl border border-black/12 bg-[#f4f3f1] transition-colors duration-200 hover:border-black/30 ${
                    item.featured && activeCategory === 'All' ? 'lg:col-span-2' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedItem(item)}
                    className="flex h-full w-full flex-col text-left focus-visible:outline-2 focus-visible:outline-[#ff5a1f]"
                  >
                    <div
                      className={`relative w-full overflow-hidden bg-[#dedad3] ${
                        item.featured && activeCategory === 'All'
                          ? 'aspect-[16/9] lg:aspect-[21/10]'
                          : 'aspect-[4/3]'
                      }`}
                    >
                      {item.image ? (
                        <ImageWithFallback
                          src={item.image}
                          alt={item.imageAlt ?? item.title}
                          title={item.title}
                          className="h-full w-full object-cover grayscale-[25%] transition-all duration-500 group-hover:scale-[1.03] group-hover:grayscale-0"
                        />
                      ) : item.experimentKind ? (
                        <ExperimentVisual kind={item.experimentKind} />
                      ) : null}
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        {/* Zero-Pill Unboxed Metadata */}
                        <div className="flex items-center gap-2 text-xs text-[#6f6b65] tabular-nums">
                          <span>{item.index}</span>
                          <span aria-hidden="true">·</span>
                          <span className="uppercase tracking-wider">{item.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.year}</span>
                        </div>

                        <div className="mt-2 flex items-start justify-between gap-3">
                          <h3 className="font-display text-xl font-bold uppercase tracking-tight text-[#0b0b0b] transition-colors group-hover:text-[#ff5a1f]">
                            {item.title}
                          </h3>
                          <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-[#6f6b65] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#ff5a1f]" />
                        </div>

                        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#4f4b45]">
                          {item.summary}
                        </p>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-black/10 pt-3 text-xs text-[#6f6b65]">
                        {item.deliverables.slice(0, 3).map((tech, idx) => (
                          <React.Fragment key={tech}>
                            {idx > 0 && <span aria-hidden="true">/</span>}
                            <span>{tech}</span>
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  </button>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Section 4: Contact Section with Interactive Brief Form & Direct Email */}
      <footer
        id="contact"
        ref={contactSectionRef}
        className="border-t border-black/14 bg-[#f4f3f1]"
      >
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-10 sm:py-24">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-start lg:gap-14">
            <div className="flex flex-col justify-between gap-8 lg:col-span-5">
              <div>
                <div className="text-xs font-medium uppercase tracking-[0.2em] text-[#6f6b65]">
                  {PORTFOLIO_PROFILE.availability}
                </div>
                <h2 className="mt-3 font-display text-3xl font-black uppercase leading-[0.95] tracking-tight text-[#0b0b0b] sm:text-5xl [text-wrap:balance]">
                  Need a Fast WordPress Site?
                </h2>
                <p className="mt-4 max-w-md text-sm leading-relaxed text-[#6f6b65]">
                  Share your scope, timeline, and goals using the brief form—or reach out directly via email.
                </p>
              </div>

              <div className="flex flex-col items-start gap-4">
                <a
                  href={`mailto:${PORTFOLIO_PROFILE.email}`}
                  className="group inline-flex items-center gap-3 font-display text-xl font-black tracking-tight text-[#0b0b0b] transition-colors hover:text-[#ff5a1f] sm:text-2xl"
                >
                  <span>{PORTFOLIO_PROFILE.email}</span>
                  <ArrowUpRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1 group-hover:-translate-y-1" />
                </a>

                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-black/15 bg-white px-4 text-xs font-semibold uppercase tracking-wider text-[#0b0b0b] transition-colors hover:border-[#0b0b0b]"
                >
                  {emailCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#ff5a1f]" />
                      <span>Email Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Email Address</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <ContactForm fallbackEmail={PORTFOLIO_PROFILE.email} />
            </div>
          </div>

          <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-black/12 pt-6 text-xs uppercase tracking-[0.18em] text-[#6f6b65]">
            <span>© 2026 {PORTFOLIO_PROFILE.brand}® Studio</span>
            <span>Website Developer · WordPress Specialist</span>
          </div>
        </div>
      </footer>

      {/* Desktop Spacebar Step Control (auto-hides at footer) */}
      <div
        className={`fixed bottom-5 left-1/2 z-30 hidden -translate-x-1/2 items-center gap-3 transition-all duration-300 md:flex ${
          atFooter || selectedItem
            ? 'pointer-events-none translate-y-4 opacity-0'
            : 'opacity-100'
        }`}
      >
        <button
          type="button"
          onClick={stepNextSection}
          className={`inline-flex h-9 items-center gap-2 rounded-md bg-[#0b0b0b] px-5 text-xs font-bold uppercase tracking-wider text-[#e9e6e1] shadow-[0_3px_0_#000,0_8px_20px_rgba(0,0,0,0.18)] transition-transform duration-100 hover:bg-[#ff5a1f] ${
            spacePressed ? 'translate-y-[3px] shadow-none' : ''
          }`}
        >
          <span>Space</span>
          <span className="text-[10px] font-medium opacity-75">· Next Section</span>
        </button>
      </div>

      {/* Fullscreen Archive Detail Lightbox Modal */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lightbox-title"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-[#f4f3f1] text-[#0b0b0b] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Top Bar */}
            <div className="flex items-center justify-between border-b border-black/12 px-5 py-4 sm:px-7">
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-[#6f6b65] tabular-nums">
                <span>{selectedItem.index}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedItem.category}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedItem.year}</span>
              </div>

              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                aria-label="Close project details"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-black/15 text-[#0b0b0b] transition-colors hover:bg-[#ff5a1f] hover:border-[#ff5a1f] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="overflow-y-auto p-5 sm:p-7">
              <div className="aspect-[16/9] w-full overflow-hidden rounded-lg border border-black/10 bg-[#dedad3]">
                {selectedItem.image ? (
                  <ImageWithFallback
                    src={selectedItem.image}
                    alt={selectedItem.imageAlt ?? selectedItem.title}
                    title={selectedItem.title}
                    className="h-full w-full object-cover"
                  />
                ) : selectedItem.experimentKind ? (
                  <ExperimentVisual kind={selectedItem.experimentKind} interactive />
                ) : null}
              </div>

              <div className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-12">
                <div className="md:col-span-7">
                  <div className="text-xs font-medium uppercase tracking-[0.16em] text-[#ff5a1f]">
                    {selectedItem.role}
                  </div>
                  <h3
                    id="lightbox-title"
                    className="mt-2 font-display text-2xl font-black uppercase tracking-tight sm:text-3xl"
                  >
                    {selectedItem.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#4f4b45] sm:text-base">
                    {selectedItem.summary}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium uppercase tracking-wider text-[#6f6b65]">
                    {selectedItem.deliverables.map((tech, idx) => (
                      <React.Fragment key={tech}>
                        {idx > 0 && <span aria-hidden="true">·</span>}
                        <span className="text-[#0b0b0b]">{tech}</span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-5 border-t border-black/12 pt-5 md:col-span-5 md:border-t-0 md:border-l md:pt-0 md:pl-7">
                  <div className="grid grid-cols-3 gap-4 md:grid-cols-1">
                    {selectedItem.metrics.map((m) => (
                      <div key={m.label}>
                        <div className="font-display text-xl font-black tracking-tight tabular-nums sm:text-2xl">
                          {m.value}
                        </div>
                        <div className="text-[11px] uppercase tracking-[0.14em] text-[#6f6b65]">
                          {m.label}
                        </div>
                      </div>
                    ))}
                  </div>

                  <a
                    href={`mailto:${PORTFOLIO_PROFILE.email}?subject=${encodeURIComponent(
                      `Project Inquiry — ${selectedItem.title}`
                    )}`}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0b0b0b] px-4 text-xs font-semibold uppercase tracking-wider text-[#f4f3f1] transition-colors hover:bg-[#ff5a1f]"
                  >
                    <span>Discuss a Similar Build</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
