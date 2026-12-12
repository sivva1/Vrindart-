import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useStore } from '../context/StoreContext';

interface JourneyChapter {
  index: string;
  label: string;
  headline: string;
  narrative: string;
  footnote: string;
}

const OFFLINE_CHAPTERS: JourneyChapter[] = [
  {
    index: '01',
    label: 'Local Markets & Melas',
    headline: 'Trusted by Hand, Long Before Online Orders',
    narrative:
      'We carried our trays directly into neighbourhood markets and festive stalls—letting families feel the solid white cement weight, inspect Ganesha’s crown, and check every brush stroke up close.',
    footnote: 'Face-to-face craft feedback shaped every mold we pour today.',
  },
  {
    index: '02',
    label: '150+ Family Mandirs',
    headline: 'Over 150 Homes Already Keep a Vrindart Piece',
    narrative:
      'From compact home altars and study tables to housewarming gifts, 150+ households welcomed our hand-cast murtis and elephant pairs after seeing them in person across local markets.',
    footnote: 'Real homes, real word-of-mouth—built one conversation at a time.',
  },
  {
    index: '03',
    label: 'Now Across India',
    headline: 'Same Market-Table Honesty, Packed for Your PIN Code',
    narrative:
      'Every online order from vrindart.in receives the exact same studio eye-check we gave across market tables—sealed in twin-divider bubble cushioning and dispatched from Muzaffarnagar.',
    footnote: 'India Post ₹80 & Express Courier ₹120 pan-India delivery.',
  },
];

export function OfflineHomesShowcase() {
  const { navigate } = useStore();
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const [hasEntered, setHasEntered] = useState(false);
  const [displayCount, setDisplayCount] = useState(150);
  const [activeChapter, setActiveChapter] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const node = sectionRef.current;
    if (!node) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setHasEntered(true);
      setDisplayCount(150);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHasEntered(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!hasEntered) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setDisplayCount(150);
      return;
    }

    let rafId = 0;
    const duration = 1200;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      setDisplayCount(Math.max(1, Math.round(eased * 150)));
      if (elapsed < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [hasEntered]);

  useEffect(() => {
    if (paused) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setActiveChapter((prev) => (prev + 1) % OFFLINE_CHAPTERS.length);
    }, 5500);

    return () => window.clearInterval(timer);
  }, [paused]);

  const currentChapter = OFFLINE_CHAPTERS[activeChapter];

  return (
    <div
      ref={sectionRef}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="pt-14 mt-14 border-t border-white/12 space-y-10"
    >
      {/* Top Split: Monumental Milestone & Poetic Lead Lines */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-end">
        <div
          className={`lg:col-span-5 space-y-4 ${
            hasEntered ? 'animate-vrindart-fade' : ''
          }`}
        >
          <p className="text-xs font-medium tracking-[0.2em] uppercase text-[#C5A059]">
            Offline Roots · Direct Household Trust
          </p>
          <div className="flex items-baseline gap-3">
            <span className="font-serif text-6xl sm:text-7xl font-semibold text-[#FAF7F2] leading-none tabular-nums">
              {displayCount}+
            </span>
            <span className="font-serif text-xl sm:text-2xl text-[#C5A059] leading-tight">
              Sacred Homes
            </span>
          </div>
          <div
            className={`h-px w-full bg-gradient-to-r from-[#C5A059] via-[#C5A059]/40 to-transparent ${
              hasEntered ? 'animate-vrindart-line' : ''
            }`}
          />
          <p className="text-sm text-[#D5CFC4] leading-relaxed">
            Placed across 150+ households through direct offline local markets—long before a single
            online cart existed.
          </p>
        </div>

        <div
          className={`lg:col-span-7 space-y-4 ${
            hasEntered ? 'animate-vrindart-fade' : ''
          }`}
          style={{ animationDelay: '110ms' }}
        >
          <h3 className="font-serif text-2xl sm:text-3xl font-medium text-[#FAF7F2] leading-snug text-balance">
            Chosen in Person. Carried Home with Faith.
          </h3>
          <p className="text-sm sm:text-base text-[#D5CFC4] leading-relaxed">
            “Jo murti haath mein rakh kar parakhi gayi ho, uska bharosa alag hota hai.” We began by
            visiting local markets and family gatherings with our handcrafted white cement
            creations—so 150+ homes could inspect the finish, stillness, and craft before bringing
            Vrindart to their mandirs.
          </p>
        </div>
      </div>

      {/* Three Hairline Quantitative Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-y border-white/12 py-6">
        <div
          className={hasEntered ? 'animate-vrindart-fade' : ''}
          style={{ animationDelay: '150ms' }}
        >
          <p className="font-serif text-xl font-medium text-[#FAF7F2] tabular-nums">
            150+ Homes Adorned
          </p>
          <p className="text-xs text-[#C5A059] mt-1">
            Sold face-to-face across offline markets & festive stalls
          </p>
        </div>

        <div
          className={hasEntered ? 'animate-vrindart-fade' : ''}
          style={{ animationDelay: '220ms' }}
        >
          <p className="font-serif text-xl font-medium text-[#FAF7F2]">
            In-Person Quality Proof
          </p>
          <p className="text-xs text-[#C5A059] mt-1">
            Refined from real questions & appreciation of 150+ families
          </p>
        </div>

        <div
          className={hasEntered ? 'animate-vrindart-fade' : ''}
          style={{ animationDelay: '290ms' }}
        >
          <p className="font-serif text-xl font-medium text-[#FAF7F2]">
            Direct Studio to Mandir
          </p>
          <p className="text-xs text-[#C5A059] mt-1">
            Zero middlemen · Packed in Muzaffarnagar for all of India
          </p>
        </div>
      </div>

      {/* Interactive Journey Chapter Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
        <div className="lg:col-span-5 flex flex-col gap-2">
          {OFFLINE_CHAPTERS.map((chapter, idx) => {
            const active = idx === activeChapter;
            return (
              <button
                key={chapter.index}
                type="button"
                onClick={() => {
                  setActiveChapter(idx);
                  setPaused(true);
                }}
                className={`text-left px-4 py-3.5 border transition-colors duration-200 flex items-center justify-between gap-3 ${
                  active
                    ? 'bg-[#15352C] border-[#C5A059] text-[#FAF7F2]'
                    : 'bg-transparent border-white/12 text-[#D5CFC4] hover:border-white/30 hover:text-[#FAF7F2]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    className={`font-serif text-sm tabular-nums shrink-0 ${
                      active ? 'text-[#C5A059]' : 'text-[#A9A398]'
                    }`}
                  >
                    {chapter.index}.
                  </span>
                  <span className="text-sm font-medium truncate">{chapter.label}</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`h-px w-6 transition-transform duration-300 ease-luxury origin-right ${
                    active ? 'bg-[#C5A059] scale-x-100' : 'bg-white/25 scale-x-50'
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div
          key={currentChapter.index}
          className="lg:col-span-7 bg-[#15352C] border border-white/12 p-6 sm:p-8 flex flex-col justify-between gap-5 animate-vrindart-fade"
        >
          <div className="space-y-3">
            <p className="text-xs font-medium text-[#C5A059] tracking-wide">
              Chapter {currentChapter.index} · {currentChapter.label}
            </p>
            <h4 className="font-serif text-2xl font-medium text-[#FAF7F2] leading-snug text-balance">
              {currentChapter.headline}
            </h4>
            <p className="text-sm text-[#D5CFC4] leading-relaxed">
              {currentChapter.narrative}
            </p>
          </div>

          <div className="pt-4 border-t border-white/12 flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-[#C5A059] italic">{currentChapter.footnote}</p>
            <button
              type="button"
              onClick={() => navigate({ page: 'shop' })}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#C5A059] text-[#0D261F] text-xs font-semibold hover:bg-[#D4B16C] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Explore Editions</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
