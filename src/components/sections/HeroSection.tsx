import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ArrowDownRight } from 'lucide-react';
import { StudioImage } from '../ui/StudioImage';

export function HeroSection() {
  const heroRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      gsap.from('[data-hero-reveal]', {
        y: 24,
        opacity: 0,
        duration: 0.9,
        stagger: 0.1,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, el);

    return () => ctx.revert();
  }, []);

  return (
    <section
      id="top"
      ref={heroRef}
      className="relative flex min-h-[min(100vh,900px)] items-center border-b border-white/[0.08] bg-gradient-to-b from-[#050505]/36 via-[#050505]/12 to-[#050505]/42 pt-24 pb-12 sm:pt-28 sm:pb-16 lg:pt-28 lg:pb-16"
    >
      <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-stretch gap-8 px-4 sm:gap-10 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-10">
        {/* Left Editorial Anchor */}
        <div className="flex flex-col justify-between lg:col-span-7 lg:py-3">
          <div>
            <p
              data-hero-reveal
              className="inline-flex items-center gap-3 font-mono text-[11px] tracking-[0.2em] text-[#a1a1aa] uppercase sm:text-xs sm:tracking-[0.24em]"
            >
              <span className="hidden h-px w-6 bg-white/30 sm:inline-block" aria-hidden="true" />
              <span>NYKTERIA 2.0 · Monochrome Luxury Streetwear</span>
            </p>

            <h1
              data-hero-reveal
              className="mt-5 font-display text-[clamp(2.5rem,8.4vw,5.75rem)] leading-[0.96] font-medium tracking-[-0.025em] text-[#f5f5f4] sm:mt-7 sm:leading-[0.94]"
            >
              Dark Discipline.
              <span className="mt-1 block text-[#8e8e96]">Woven in Shadow.</span>
            </h1>

            <p
              data-hero-reveal
              className="mt-5 max-w-xl text-sm leading-relaxed text-[#a1a1aa] sm:mt-7 sm:text-base lg:text-[17px]"
            >
              Architectural silhouettes built from dense, high-twist black
              textiles. Scroll through the microscopic fiber lattice into the
              studio study below.
            </p>
          </div>

          <div
            data-hero-reveal
            className="mt-8 flex flex-col items-stretch gap-4 border-t border-white/[0.09] pt-6 sm:mt-10 sm:flex-row sm:flex-wrap sm:items-center sm:gap-7 sm:pt-7"
          >
            <a
              href="#fabric-scene"
              className="inline-flex min-h-[44px] items-center justify-center gap-3 bg-[#f5f5f4] px-6 py-3.5 text-xs font-semibold tracking-[0.16em] text-[#050505] uppercase transition-colors duration-200 hover:bg-[#d4d4d8] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f5f4]"
            >
              <span>Enter 3D Fabric Study</span>
              <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
            </a>

            <a
              href="#collection"
              className="inline-flex min-h-[40px] items-center justify-center self-center border-b border-white/25 pb-1 text-xs font-medium tracking-[0.16em] text-[#f5f5f4] uppercase transition-colors duration-200 hover:border-[#f5f5f4] hover:text-white whitespace-nowrap shrink-0 sm:self-auto focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f5f5f4]"
            >
              View Archive Collection
            </a>
          </div>
        </div>

        {/* Right Studio Chiaroscuro Frame */}
        <div
          data-hero-reveal
          className="relative aspect-[4/3] min-h-[250px] overflow-hidden border border-white/[0.1] bg-[#08080a] sm:min-h-[360px] lg:col-span-5 lg:aspect-auto lg:min-h-[520px]"
        >
          <StudioImage
            src="/src/assets/images/nykteria_featured_silhouette_1796487400384.jpg"
            alt="Fallen Angel — Dark Discipline Hoodie in matte-black heavyweight cotton"
            titleFallback="Fallen Angel — Dark Discipline Hoodie"
            loading="eager"
            className="lg:h-full"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050505]/95 via-[#050505]/15 to-transparent" />
          <div className="absolute right-4 bottom-4 left-4 flex items-end justify-between gap-3 border-t border-white/[0.14] pt-3 sm:right-6 sm:bottom-5 sm:left-6 sm:pt-4">
            <div className="min-w-0">
              <p className="font-mono text-[10px] tracking-[0.18em] text-[#a1a1aa] uppercase sm:text-[11px] sm:tracking-[0.2em]">
                Chapter I · Flagship
              </p>
              <p className="mt-0.5 truncate font-display text-lg text-[#f5f5f4] sm:mt-1 sm:text-xl">
                Fallen Angel — Dark Discipline
              </p>
            </div>
            <span className="shrink-0 font-mono text-xs text-[#f5f5f4] tabular-nums">
              ₹999
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
