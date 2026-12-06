import { memo, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const DISCIPLINE_PILLARS = [
  {
    index: '01',
    title: 'Dark Discipline',
    body: 'Every proportion is stripped of ornament. Volume, seam placement, and shadow lines carry the entire visual weight without decorative graphics.',
  },
  {
    index: '02',
    title: 'Gothic Warrior Architecture',
    body: 'Inspired by protective medieval drapery and brutalist concrete monoliths—articulated shoulders, elongated hems, and disciplined vertical poise.',
  },
  {
    index: '03',
    title: 'Microscopic Textile Rigor',
    body: 'Constructed from high-twist long-staple cottons and dense felted wools engineered to absorb harsh light and hold structural silhouette over years of wear.',
  },
] as const;

export const AboutSection = memo(function AboutSection() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      gsap.from('[data-about-item]', {
        y: 22,
        opacity: 0,
        duration: 0.75,
        stagger: 0.12,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: el,
          start: 'top 78%',
          once: true,
        },
      });
    }, el);

    return () => ctx.revert();
  }, []);

  return (
    <section
      id="about"
      ref={sectionRef}
      className="scroll-mt-16 border-b border-white/[0.08] bg-[#050505]/30 pt-20 pb-16 sm:pt-24 sm:pb-20 lg:py-28"
    >
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 sm:gap-12 sm:px-6 lg:grid-cols-12 lg:px-10">
        <div className="lg:col-span-5" data-about-item>
          <p className="font-mono text-xs tracking-[0.22em] text-[#a1a1aa] uppercase">
            04. About NYKTERIA
          </p>
          <h2 className="mt-3 font-display text-3xl leading-[1.06] font-medium tracking-tight text-[#f5f5f4] sm:text-5xl">
            Armor distilled to pure monochrome form.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[#a1a1aa] sm:mt-6 sm:text-base">
            NYKTERIA operates at the intersection of gothic restraint and
            contemporary technical tailoring. No seasonal noise, no color
            compromise—only black textile architecture refined thread by thread.
          </p>
        </div>

        <div className="divide-y divide-white/[0.08] border border-white/[0.1] bg-[#08080a]/88 px-6 sm:px-8 lg:col-span-7">
          {DISCIPLINE_PILLARS.map((pillar) => (
            <div
              key={pillar.index}
              data-about-item
              className="grid grid-cols-1 gap-3 py-6 sm:grid-cols-12 sm:items-baseline sm:gap-4 sm:py-8"
            >
              <span className="font-mono text-xs text-[#71717a] tabular-nums sm:col-span-2">
                {pillar.index}
              </span>
              <div className="sm:col-span-10">
                <h3 className="font-display text-xl font-medium text-[#f5f5f4] sm:text-2xl">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#a1a1aa] sm:text-base">
                  {pillar.body}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
});

export default AboutSection;
