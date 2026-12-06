import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ChevronDown, ChevronUp } from 'lucide-react';
import {
  FabricSceneStage,
  STAGE_PRESETS,
} from '../../three/cameraPath';
import { TextileConstruction } from '../../three/textileMaps';
import { StudioImage } from '../ui/StudioImage';

gsap.registerPlugin(ScrollTrigger);

const FabricTunnelScene = lazy(() => import('./FabricTunnelScene'));

interface WebGLErrorBoundaryState {
  hasError: boolean;
}

class WebGLErrorBoundary extends Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  WebGLErrorBoundaryState
> {
  state: WebGLErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): WebGLErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface FabricSceneSectionProps {
  onVisibilityChange?: (visible: boolean) => void;
  featuredImageSrc?: string;
}

export function FabricSceneSection({
  onVisibilityChange,
  featuredImageSrc,
}: FabricSceneSectionProps = {}) {
  const sectionRef = useRef<HTMLElement>(null);
  const targetProgressRef = useRef<number>(0.06);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const wakeTriggerRef = useRef<(() => void) | null>(null);
  const scrollTriggerRef = useRef<ScrollTrigger | null>(null);

  const depthTextRef = useRef<HTMLSpanElement>(null);
  const mobileDepthTextRef = useRef<HTMLSpanElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const vignetteRef = useRef<HTMLDivElement>(null);

  const [activeStage, setActiveStage] = useState<FabricSceneStage>('microscopic');
  const [construction, setConstruction] = useState<TextileConstruction>('knit');
  const [controlsCollapsed, setControlsCollapsed] = useState<boolean>(false);
  const [isVisible, setIsVisible] = useState<boolean>(true);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    try {
      const c = document.createElement('canvas');
      const ok = Boolean(c.getContext('webgl2') || c.getContext('webgl'));
      return !ok;
    } catch {
      return true;
    }
  });

  // Pre-warm slightly before viewport entry and pause 3D rendering when scrolled well out of view
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    let inViewport = false;
    const syncVisibility = () => {
      const visible = inViewport && !document.hidden;
      setIsVisible(visible);
      onVisibilityChange?.(visible);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        inViewport = entries[0]?.isIntersecting ?? true;
        syncVisibility();
      },
      { rootMargin: '260px 0px', threshold: 0.01 },
    );
    observer.observe(el);

    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', syncVisibility);
      onVisibilityChange?.(false);
    };
  }, [onVisibilityChange]);

  // Direct DOM refs driven from a single R3F frame source of truth (zero double-damping jitter)
  const handleProgressTick = useCallback((progress: number) => {
    const pct = Math.round(progress * 100);
    const label = `Depth ${String(pct).padStart(3, '0')}%`;
    if (depthTextRef.current) {
      depthTextRef.current.textContent = label;
    }
    if (mobileDepthTextRef.current) {
      mobileDepthTextRef.current.textContent = `${String(pct).padStart(3, '0')}%`;
    }
    if (progressBarRef.current) {
      progressBarRef.current.style.transform = `scaleX(${Math.max(0.01, progress)})`;
    }
    if (sectionRef.current) {
      sectionRef.current.setAttribute('data-camera-progress', String(pct));
    }
  }, []);

  const handleVignetteUpdate = useCallback((opacity: number) => {
    if (vignetteRef.current) {
      vignetteRef.current.style.opacity = String(opacity);
    }
  }, []);

  const handleStageChange = useCallback((stage: FabricSceneStage) => {
    setActiveStage((prev) => (prev === stage ? prev : stage));
  }, []);

  // ScrollTrigger strictly tracks raw scroll position; R3F useFrame owns the single damping curve
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      scrollTriggerRef.current = ScrollTrigger.create({
        trigger: el,
        start: 'top top',
        end: 'bottom bottom',
        scrub: false,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          targetProgressRef.current = self.progress;
          wakeTriggerRef.current?.();
        },
      });
    }, el);

    const handleRefresh = () => {
      ScrollTrigger.refresh();
    };
    window.addEventListener('nykteria:layout-updated', handleRefresh);

    return () => {
      window.removeEventListener('nykteria:layout-updated', handleRefresh);
      scrollTriggerRef.current = null;
      ctx.revert();
    };
  }, []);

  // Stage preset buttons smoothly scroll the window to match ScrollTrigger position (no snap-back)
  const jumpToStage = (presetProgress: number, stageId: FabricSceneStage) => {
    targetProgressRef.current = presetProgress;
    wakeTriggerRef.current?.();

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    const st = scrollTriggerRef.current;
    if (st && st.end > st.start) {
      const targetScrollY = st.start + presetProgress * (st.end - st.start);
      window.scrollTo({
        top: Math.max(0, targetScrollY),
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    } else if (sectionRef.current) {
      const rect = sectionRef.current.getBoundingClientRect();
      const absTop = window.scrollY + rect.top;
      const span = Math.max(1, rect.height - window.innerHeight);
      window.scrollTo({
        top: Math.max(0, absTop + presetProgress * span),
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    }

    if (prefersReducedMotion) {
      setActiveStage(stageId);
      handleProgressTick(presetProgress);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
    pointerRef.current = { x: nx, y: ny };
  };

  const activePreset =
    STAGE_PRESETS.find((preset) => preset.id === activeStage) ?? STAGE_PRESETS[0];

  const fallbackView = (
    <div className="relative flex h-full w-full items-center justify-center bg-[#050505]">
      <StudioImage
        src="/src/assets/images/nykteria_study_layering_1796487401107.jpg"
        alt="Macro study of heavyweight matte-black combed cotton knit"
        titleFallback="NYKTERIA Macro Textile Study"
        className="opacity-55"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#050505] via-transparent to-[#050505]/70" />
    </div>
  );

  const shortMobileLabel: Record<FabricSceneStage, string> = {
    microscopic: 'Macro',
    transit: 'Fibers',
    studio: 'Studio',
  };

  return (
    <section
      id="fabric-scene"
      ref={sectionRef}
      data-testid="fabric-scene-section"
      data-scene-stage={activeStage}
      data-camera-progress="6"
      className="relative h-[185vh] w-full bg-[#050505] sm:h-[220vh]"
      aria-label="Interactive 3D Fabric Journey"
    >
      <div
        onPointerMove={handlePointerMove}
        className="sticky top-0 h-screen w-full overflow-hidden bg-[#050505]"
      >
        {/* Dedicated WebGL Mount Container */}
        <div
          data-testid="fabric-canvas-mount"
          className="absolute inset-0 h-full w-full"
        >
          {webglUnavailable ? (
            fallbackView
          ) : (
            <WebGLErrorBoundary fallback={fallbackView}>
              <Suspense fallback={fallbackView}>
                <FabricTunnelScene
                  targetProgressRef={targetProgressRef}
                  pointerRef={pointerRef}
                  wakeTriggerRef={wakeTriggerRef}
                  construction={construction}
                  isSceneVisible={isVisible}
                  featuredImageSrc={featuredImageSrc}
                  onProgressTick={handleProgressTick}
                  onStageChange={handleStageChange}
                  onVignetteUpdate={handleVignetteUpdate}
                  onWebGLContextLost={() => setWebglUnavailable(true)}
                />
              </Suspense>
            </WebGLErrorBoundary>
          )}
        </div>

        {/* Controlled macro lens optical vignette (zero WebGL pass cost) */}
        <div
          ref={vignetteRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_44%,rgba(5,5,5,0.88)_100%)] transition-opacity duration-300"
          style={{ opacity: 0.82 }}
        />

        {/* Top-left editorial caption & textile construction toggle */}
        <div className="pointer-events-none absolute top-20 right-4 left-4 z-10 flex items-start justify-between gap-3 sm:top-24 sm:right-10 sm:left-10">
          <div className="pointer-events-auto max-w-[260px] border border-white/[0.12] bg-[#050505]/90 px-3.5 py-2.5 sm:max-w-sm sm:px-4 sm:py-3">
            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-[10px] tracking-[0.2em] text-[#a1a1aa] uppercase tabular-nums sm:text-[11px] sm:tracking-[0.22em]">
                {activePreset.index} /{' '}
                {activeStage === 'studio' ? 'Studio Reveal' : 'Cotton Macro'}
              </p>
              <span
                ref={mobileDepthTextRef}
                className="font-mono text-[10px] text-[#f5f5f4] tabular-nums sm:hidden"
              >
                006%
              </span>
            </div>
            <h2 className="mt-1 font-display text-xl font-medium tracking-tight text-[#f5f5f4] sm:text-3xl">
              {activePreset.label}
            </h2>
            <p className="mt-1 hidden text-xs leading-relaxed text-[#a1a1aa] sm:block sm:text-sm">
              {activePreset.summary}
            </p>

            {activeStage !== 'studio' && (
              <div
                role="group"
                aria-label="Fabric construction type"
                className="mt-2.5 flex items-center gap-1.5 border-t border-white/[0.08] pt-2.5 sm:mt-3"
              >
                <button
                  type="button"
                  onClick={() => setConstruction('knit')}
                  aria-pressed={construction === 'knit'}
                  className={`min-h-[34px] px-2.5 py-1 font-mono text-[10px] tracking-[0.1em] uppercase transition-colors duration-150 whitespace-nowrap sm:text-[11px] ${
                    construction === 'knit'
                      ? 'bg-[#f5f5f4] font-medium text-[#050505]'
                      : 'bg-[#111114] text-[#a1a1aa] hover:text-[#f5f5f4]'
                  }`}
                >
                  Interlock Knit
                </button>
                <button
                  type="button"
                  onClick={() => setConstruction('twill')}
                  aria-pressed={construction === 'twill'}
                  className={`min-h-[34px] px-2.5 py-1 font-mono text-[10px] tracking-[0.1em] uppercase transition-colors duration-150 whitespace-nowrap sm:text-[11px] ${
                    construction === 'twill'
                      ? 'bg-[#f5f5f4] font-medium text-[#050505]'
                      : 'bg-[#111114] text-[#a1a1aa] hover:text-[#f5f5f4]'
                  }`}
                >
                  Heavy Twill
                </button>
              </div>
            )}
          </div>

          <div className="hidden border border-white/[0.12] bg-[#050505]/90 px-3.5 py-2 sm:block">
            <span
              ref={depthTextRef}
              className="font-mono text-xs tracking-[0.12em] text-[#f5f5f4] tabular-nums"
            >
              Depth 006%
            </span>
          </div>
        </div>

        {/* Collapsible Bottom Control Dock (Compact single-row grid on mobile & desktop) */}
        <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 flex w-[94vw] max-w-[760px] -translate-x-1/2 flex-col items-center sm:bottom-5">
          <button
            type="button"
            onClick={() => setControlsCollapsed((prev) => !prev)}
            aria-expanded={!controlsCollapsed}
            className="pointer-events-auto mb-1.5 inline-flex min-h-[32px] items-center gap-1.5 border border-white/[0.14] bg-[#08080a]/95 px-3 py-1 font-mono text-[10px] tracking-[0.14em] text-[#d4d4d8] uppercase transition-colors duration-150 hover:border-white/35 hover:text-[#f5f5f4] whitespace-nowrap shrink-0 sm:mb-2 sm:px-3.5 sm:py-1.5 sm:text-[11px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f5f4]"
          >
            {controlsCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Show Camera Stages</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hide Controls</span>
              </>
            )}
          </button>

          {!controlsCollapsed && (
            <div className="pointer-events-auto w-full border border-white/[0.12] bg-[#08080a]/95 p-1.5 sm:p-2">
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                {STAGE_PRESETS.map((preset) => {
                  const isActive = preset.id === activeStage;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => jumpToStage(preset.progress, preset.id)}
                      className={`flex min-h-[42px] items-center justify-center gap-1.5 px-2 py-2 text-center transition-colors duration-150 whitespace-nowrap shrink-0 sm:justify-between sm:px-3.5 sm:py-2.5 sm:text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f5f4] ${
                        isActive
                          ? 'bg-[#f5f5f4] text-[#050505]'
                          : 'bg-[#111114] text-[#a1a1aa] hover:bg-[#1a1a1f] hover:text-[#f5f5f4]'
                      }`}
                    >
                      <span className="text-[11px] font-medium tracking-wide sm:hidden">
                        {preset.index}. {shortMobileLabel[preset.id]}
                      </span>
                      <span className="hidden text-xs font-medium tracking-wide sm:inline">
                        {preset.index}. {preset.label}
                      </span>
                      <span
                        className={`hidden font-mono text-[11px] tabular-nums sm:inline ${
                          isActive ? 'text-[#050505]/70' : 'text-[#71717a]'
                        }`}
                      >
                        {Math.round(preset.progress * 100)}%
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-1.5 h-0.5 w-full overflow-hidden bg-white/[0.08] sm:mt-2">
                <div
                  ref={progressBarRef}
                  className="h-full w-full origin-left bg-[#f5f5f4]"
                  style={{ transform: 'scaleX(0.06)' }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
