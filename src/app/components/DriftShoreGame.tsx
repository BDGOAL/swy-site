import {
  useState,
  useMemo,
  useCallback,
  useRef,
  useEffect,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { products, type Product } from "../data/products";
import { PDP_STORY_BODY_ZH, PDP_STORY_INTRO_ZH } from "../data/productPdpStoryZh";
import { PDP_STORY_BODY_EN, PDP_STORY_INTRO_EN } from "../data/productPdpStoryEn";
import {
  productDescriptor,
  productName,
  productTheme,
} from "../lib/productLocale";
import { ROUTES } from "../constants/routes";
import { useDriftShoreModal } from "../context/DriftShoreModalContext";
import { useLanguage } from "../context/LanguageContext";
import {
  EDITORIAL_EASE,
  usePrefersReducedMotion,
} from "../utils/editorialLandingMotion";
import { LocalizedLink } from "./LocalizedLink";

interface BottleHotspot {
  code: string;
  x: number;
  y: number;
  w: number;
  h: number;
  labelBelow?: boolean;
}

/**
 * Exact bottle centers calibrated against `public/shore/drift-shore-35mm.webp` (1344x756).
 * Pure silver-halide light focus — zero crosshair frames or artificial circles.
 */
const SHORE_HOTSPOTS: readonly BottleHotspot[] = [
  { code: "01", x: 15.0, y: 69.0, w: 16.0, h: 16.0 },
  { code: "02", x: 19.8, y: 50.5, w: 13.5, h: 12.5 },
  { code: "03", x: 39.0, y: 58.2, w: 14.5, h: 14.0 },
  { code: "04", x: 51.5, y: 74.5, w: 15.5, h: 15.0 },
  { code: "05", x: 55.5, y: 39.2, w: 12.5, h: 11.5, labelBelow: true },
  { code: "06", x: 65.0, y: 49.5, w: 13.5, h: 12.5 },
  { code: "07", x: 77.2, y: 62.5, w: 15.5, h: 14.0 },
  { code: "08", x: 87.2, y: 43.2, w: 13.5, h: 12.5, labelBelow: true },
] as const;

/** Deterministic scent vapor & cork dust particles emitted at the uncork beat */
const CORK_PARTICLES = [
  { id: 1, dx: -44, dy: -88, size: 3.5, delay: 0.04, dur: 0.88, warm: true },
  { id: 2, dx: -26, dy: -112, size: 2.5, delay: 0.08, dur: 0.96, warm: false },
  { id: 3, dx: -12, dy: -96, size: 4, delay: 0.02, dur: 0.92, warm: true },
  { id: 4, dx: 8, dy: -124, size: 3, delay: 0.06, dur: 1.02, warm: false },
  { id: 5, dx: 24, dy: -102, size: 3.5, delay: 0.03, dur: 0.86, warm: true },
  { id: 6, dx: 42, dy: -84, size: 2.5, delay: 0.1, dur: 0.94, warm: false },
  { id: 7, dx: -34, dy: -66, size: 2, delay: 0.12, dur: 0.84, warm: true },
  { id: 8, dx: 34, dy: -70, size: 2.2, delay: 0.09, dur: 0.88, warm: true },
  { id: 9, dx: -6, dy: -136, size: 2.4, delay: 0.14, dur: 1.05, warm: false },
  { id: 10, dx: 16, dy: -78, size: 2.8, delay: 0.05, dur: 0.82, warm: true },
  { id: 11, dx: -19, dy: -74, size: 2, delay: 0.16, dur: 0.9, warm: false },
  { id: 12, dx: 4, dy: -64, size: 3, delay: 0.11, dur: 0.85, warm: true },
] as const;

/** Quiet floating warm dust motes orbiting outside the open parchment */
const AMBIENT_MOTES = [
  { id: 1, left: "8%", top: "24%", size: 3, dx: "16px", dur: "8.2s", delay: "0s", alpha: 0.34 },
  { id: 2, left: "16%", top: "74%", size: 2.5, dx: "-12px", dur: "9.4s", delay: "1.6s", alpha: 0.28 },
  { id: 3, left: "86%", top: "28%", size: 3.5, dx: "-18px", dur: "7.8s", delay: "0.9s", alpha: 0.36 },
  { id: 4, left: "92%", top: "66%", size: 2.5, dx: "12px", dur: "8.8s", delay: "2.3s", alpha: 0.26 },
  { id: 5, left: "24%", top: "14%", size: 2, dx: "10px", dur: "10.2s", delay: "3.1s", alpha: 0.22 },
  { id: 6, left: "78%", top: "84%", size: 3, dx: "-14px", dur: "9.1s", delay: "1.2s", alpha: 0.3 },
  { id: 7, left: "6%", top: "52%", size: 2, dx: "18px", dur: "7.4s", delay: "2.8s", alpha: 0.25 },
  { id: 8, left: "94%", top: "44%", size: 2.2, dx: "-16px", dur: "8.6s", delay: "0.4s", alpha: 0.28 },
] as const;

function shuffleProducts(source: readonly Product[]): Product[] {
  const arr = [...source];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function splitStoryParagraphs(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Directional capillary ink-bleed block driven by opening rhythm or by
 * IntersectionObserver + scroll reach rooted at the full-modal scroller
 * (so paragraphs ink in smoothly as the entire physical parchment scrolls).
 */
function InkBleedBlock({
  children,
  scrollRootRef,
  initialDelayMs,
  instant,
  reduce,
  variant = "sweep",
  className = "",
  style: extraStyle,
  as = "p",
}: {
  children: ReactNode;
  scrollRootRef: React.RefObject<HTMLDivElement | null>;
  initialDelayMs?: number;
  instant: boolean;
  reduce: boolean;
  variant?: "sweep" | "title";
  className?: string;
  style?: CSSProperties;
  as?: "p" | "div" | "h3";
}) {
  const elRef = useRef<HTMLElement | null>(null);
  const isInitial = initialDelayMs !== undefined;
  const [inked, setInked] = useState<boolean>(reduce || instant || isInitial);

  useEffect(() => {
    if (reduce || instant || isInitial) {
      setInked(true);
      return;
    }

    const node = elRef.current;
    const root = scrollRootRef.current;
    if (!node) return;

    const checkIfReached = () => {
      const nodeRect = node.getBoundingClientRect();
      const rootBottom = root
        ? root.getBoundingClientRect().bottom
        : window.innerHeight;
      if (nodeRect.top <= rootBottom - 16) {
        setInked(true);
        return true;
      }
      return false;
    };

    if (checkIfReached()) return;

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                if (entry.isIntersecting || checkIfReached()) {
                  setInked(true);
                  observer.disconnect();
                  break;
                }
              }
            },
            {
              root: root ?? null,
              rootMargin: "0px 0px -4% 0px",
              threshold: 0.05,
            }
          )
        : null;

    observer?.observe(node);

    const onScroll = () => {
      if (checkIfReached()) {
        observer?.disconnect();
        scrollTarget.removeEventListener("scroll", onScroll);
      }
    };
    const scrollTarget: EventTarget = root ?? window;
    scrollTarget.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      observer?.disconnect();
      scrollTarget.removeEventListener("scroll", onScroll);
    };
  }, [reduce, instant, isInitial, scrollRootRef]);

  const variantClass =
    variant === "title" ? "swy-ink-bleed-item--title" : "";
  const inkStateClass =
    reduce || instant
      ? `swy-ink-bleed-item ${variantClass} is-ink-instant`
      : inked
        ? `swy-ink-bleed-item ${variantClass} is-inked`
        : `swy-ink-bleed-item ${variantClass}`;

  const mergedStyle = {
    ...extraStyle,
    "--ink-delay":
      !reduce && !instant && isInitial ? `${initialDelayMs}ms` : "70ms",
  } as CSSProperties;

  if (as === "div") {
    return (
      <div
        ref={elRef as React.RefObject<HTMLDivElement>}
        className={`${inkStateClass} ${className}`}
        style={mergedStyle}
      >
        {children}
      </div>
    );
  }

  if (as === "h3") {
    return (
      <h3
        ref={elRef as React.RefObject<HTMLHeadingElement>}
        className={`${inkStateClass} ${className}`}
        style={mergedStyle}
      >
        {children}
      </h3>
    );
  }

  return (
    <p
      ref={elRef as React.RefObject<HTMLParagraphElement>}
      className={`${inkStateClass} ${className}`}
      style={mergedStyle}
    >
      {children}
    </p>
  );
}

/**
 * Dimensional 4-beat tactile ritual (zero black flash between beats):
 *   shore   -> 8 bottles on 3D-tilting wet black sand with moonlight focus (zero crosshairs/circles)
 *   pickup  -> selected bottle lifts upright in 3D perspective with alpha-masked glass sweep
 *   uncork  -> cork twists with anticipation then pops free, releasing scent vapor & motes
 *   extract -> twine loosens, parchment slides out & pivots horizontal as bottle recedes in DOF
 *   unfurl  -> entire physical deckle-edge rag parchment unrolls and scrolls as one continuous scroll
 */
type ShorePhase = "shore" | "pickup" | "uncork" | "extract" | "unfurl";

export function DriftShoreGame() {
  const { isOpen, closeShoreModal } = useDriftShoreModal();
  const { locale } = useLanguage();
  const isEn = locale === "en";
  const reduce = usePrefersReducedMotion();

  const modalScrollRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const shoreTiltRef = useRef<HTMLDivElement>(null);
  const shoreCardRef = useRef<HTMLDivElement>(null);
  const parchmentFrameRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef<number[]>([]);

  const [tideMapping, setTideMapping] = useState<Product[]>(() =>
    shuffleProducts(products)
  );
  const [phase, setPhase] = useState<ShorePhase>("shore");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [pickedSpotIdx, setPickedSpotIdx] = useState<number | null>(null);
  const [discoveredSpots, setDiscoveredSpots] = useState<number[]>([]);
  const [revealAllInk, setRevealAllInk] = useState(false);
  const [showScrollCue, setShowScrollCue] = useState(true);
  const [shockwaveOrigin, setShockwaveOrigin] = useState<{
    x: number;
    y: number;
    key: number;
  } | null>(null);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  // Preload shoreline + bottle glass + authentic deckled parchment + rolled paper endcaps
  useEffect(() => {
    const assets = [
      "/shore/drift-shore-35mm.webp",
      "/shore/drift-bottle-glass.webp",
      "/shore/parchment-texture.webp",
      "/shore/parchment-roll-top.webp",
      "/shore/parchment-roll-bottom.webp",
    ];
    assets.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
    return clearAllTimers;
  }, [clearAllTimers]);

  const resetShoreTilt = useCallback(() => {
    const wrapper = shoreTiltRef.current;
    const card = shoreCardRef.current;
    if (wrapper) wrapper.classList.remove("is-hover");
    if (card) {
      card.classList.remove("is-tilting");
      card.style.setProperty("--shore-rx", "0deg");
      card.style.setProperty("--shore-ry", "0deg");
    }
  }, []);

  // Pointer-tracked 3D tilt + moonlight glare on flat outer shoreline wrapper (zero re-renders)
  const handleShorePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (reduce || phase !== "shore" || e.pointerType === "touch") return;
      const wrapper = shoreTiltRef.current;
      const card = shoreCardRef.current;
      if (!wrapper || !card) return;
      const rect = wrapper.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      const MAX_DEG = 3.8;
      wrapper.classList.add("is-hover");
      card.classList.add("is-tilting");
      card.style.setProperty("--shore-ry", `${((px - 0.5) * MAX_DEG * 2).toFixed(2)}deg`);
      card.style.setProperty("--shore-rx", `${((0.5 - py) * MAX_DEG * 2).toFixed(2)}deg`);
      card.style.setProperty("--shore-gx", `${(px * 100).toFixed(1)}%`);
      card.style.setProperty("--shore-gy", `${(py * 100).toFixed(1)}%`);
    },
    [reduce, phase]
  );

  // Subtle warm candlelight sheen tracking cursor across the parchment surface (zero re-renders)
  const handleParchmentPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (reduce || e.pointerType === "touch") return;
      const frame = parchmentFrameRef.current;
      if (!frame) return;
      const rect = frame.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      frame.classList.add("is-hover");
      frame.style.setProperty("--paper-gx", `${(px * 100).toFixed(1)}%`);
      frame.style.setProperty("--paper-gy", `${(py * 100).toFixed(1)}%`);
    },
    [reduce]
  );

  const handleParchmentPointerLeave = useCallback(() => {
    parchmentFrameRef.current?.classList.remove("is-hover");
  }, []);

  const handleCloseModal = useCallback(() => {
    clearAllTimers();
    resetShoreTilt();
    closeShoreModal();
  }, [clearAllTimers, resetShoreTilt, closeShoreModal]);

  // Reset ritual stage cleanly whenever modal closes so reopening always starts on the shore
  useEffect(() => {
    if (!isOpen) {
      clearAllTimers();
      resetShoreTilt();
      setPhase("shore");
      setHoveredIdx(null);
      setRevealAllInk(false);
      setShowScrollCue(true);
      setShockwaveOrigin(null);
    }
  }, [isOpen, clearAllTimers, resetShoreTilt]);

  // Lock body scroll, manage focus entry & restoration, and bind Escape while modal is open
  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      dialogRef.current?.focus({ preventScroll: true });
    }, 40);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleCloseModal();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus?.({ preventScroll: true });
    };
  }, [isOpen, handleCloseModal]);

  // Reset scroll to top when entering unfurl and toggle bottom scroll cue based on whole-modal scroll
  useEffect(() => {
    const scroller = modalScrollRef.current;
    if (!scroller) return;

    scroller.scrollTop = 0;
    if (phase !== "unfurl") return;

    const updateCue = () => {
      const remaining =
        scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
      setShowScrollCue(remaining > 140 && scroller.scrollTop < 120);
    };

    const raf = window.requestAnimationFrame(updateCue);
    const settledTimer = window.setTimeout(updateCue, 800);
    scroller.addEventListener("scroll", updateCue, { passive: true });
    window.addEventListener("resize", updateCue, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(settledTimer);
      scroller.removeEventListener("scroll", updateCue);
      window.removeEventListener("resize", updateCue);
    };
  }, [phase, pickedSpotIdx, locale]);

  const handleBackToShore = useCallback(() => {
    clearAllTimers();
    resetShoreTilt();
    setPhase("shore");
    setHoveredIdx(null);
    setRevealAllInk(false);
    setShowScrollCue(true);
    setShockwaveOrigin(null);
    if (modalScrollRef.current) modalScrollRef.current.scrollTop = 0;
  }, [clearAllTimers, resetShoreTilt]);

  const skipToUnfurl = useCallback(() => {
    clearAllTimers();
    setPhase("unfurl");
  }, [clearAllTimers]);

  const handlePickBottle = useCallback(
    (spotIdx: number) => {
      if (phase !== "shore") return;
      clearAllTimers();
      resetShoreTilt();
      setPickedSpotIdx(spotIdx);
      setHoveredIdx(spotIdx);
      setRevealAllInk(false);
      setShowScrollCue(true);
      setDiscoveredSpots((prev) =>
        prev.includes(spotIdx) ? prev : [...prev, spotIdx]
      );

      const spot = SHORE_HOTSPOTS[spotIdx];
      if (spot && !reduce) {
        setShockwaveOrigin({ x: spot.x, y: spot.y, key: Date.now() });
      }

      if (reduce) {
        setPhase("unfurl");
        return;
      }

      setPhase("pickup");

      const t1 = window.setTimeout(() => {
        setPhase("uncork");
      }, 520);

      const t2 = window.setTimeout(() => {
        setPhase("extract");
      }, 1140);

      const t3 = window.setTimeout(() => {
        setPhase("unfurl");
      }, 1860);

      timersRef.current = [t1, t2, t3];
    },
    [phase, clearAllTimers, resetShoreTilt, reduce]
  );

  const handleNewTide = useCallback(() => {
    clearAllTimers();
    resetShoreTilt();
    setPhase("shore");
    setHoveredIdx(null);
    setPickedSpotIdx(null);
    setDiscoveredSpots([]);
    setRevealAllInk(false);
    setShockwaveOrigin(null);
    setTideMapping((prev) => shuffleProducts(prev));
  }, [clearAllTimers, resetShoreTilt]);

  const pickedProduct =
    pickedSpotIdx !== null ? tideMapping[pickedSpotIdx] ?? null : null;
  const activeSpot =
    pickedSpotIdx !== null
      ? SHORE_HOTSPOTS[pickedSpotIdx]
      : hoveredIdx !== null
        ? SHORE_HOTSPOTS[hoveredIdx]
        : null;

  const activeDetails = useMemo(() => {
    if (!pickedProduct || pickedSpotIdx === null) return null;
    const descriptor = productDescriptor(pickedProduct, locale);
    const family = productTheme(pickedProduct, locale);
    const notesList = [
      ...(pickedProduct.notes?.top?.[locale]?.slice(0, 2) || []),
      ...(pickedProduct.notes?.heart?.[locale]?.slice(0, 2) || []),
      ...(pickedProduct.notes?.base?.[locale]?.slice(0, 2) || []),
    ].filter(Boolean);

    const introRaw = isEn
      ? PDP_STORY_INTRO_EN[pickedProduct.id] || pickedProduct.shortStory.en
      : PDP_STORY_INTRO_ZH[pickedProduct.id] || pickedProduct.shortStory.zh;
    const bodyRaw = isEn
      ? PDP_STORY_BODY_EN[pickedProduct.id] || pickedProduct.longStory?.en || ""
      : PDP_STORY_BODY_ZH[pickedProduct.id] || pickedProduct.longStory?.zh || "";

    const introParagraphs = splitStoryParagraphs(introRaw);
    const bodyParagraphs = splitStoryParagraphs(bodyRaw);

    return {
      code: SHORE_HOTSPOTS[pickedSpotIdx]?.code ?? "01",
      descriptor,
      family,
      notesList,
      introParagraphs,
      bodyParagraphs,
    };
  }, [pickedProduct, pickedSpotIdx, locale, isEn]);

  const isRitualInFlight =
    phase === "pickup" || phase === "uncork" || phase === "extract";
  const isUnfurled =
    phase === "unfurl" && Boolean(pickedProduct && activeDetails);

  const ritualCaption = useMemo(() => {
    const code = activeSpot?.code ?? "01";
    if (phase === "pickup") {
      return isEn
        ? `Lifting bottle ${code} from the tide…`
        : `正從岸邊拾起漂流瓶 ${code}…`;
    }
    if (phase === "uncork") {
      return isEn ? "Uncorking the glass neck…" : "輕旋拔塞，解封瓶口…";
    }
    if (phase === "extract") {
      return isEn
        ? "Drawing out the rolled parchment…"
        : "抽出捲好的羊皮紙信…";
    }
    return "";
  }, [phase, activeSpot?.code, isEn]);

  return (
    <AnimatePresence>
      {isOpen ? (
        <motion.div
          ref={modalScrollRef}
          key="drift-shore-modal-root"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{
            duration: reduce ? 0 : 0.32,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="swy-keep-dark swy-modal-scroller fixed inset-0 z-[115] overflow-y-auto bg-[#050609]/92 backdrop-blur-[12px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) handleCloseModal();
          }}
        >
          {/* Ambient candlelight radial depth behind the open parchment */}
          <motion.div
            className="pointer-events-none fixed inset-0"
            aria-hidden="true"
            animate={{
              opacity: isUnfurled ? 1 : isRitualInFlight ? 0.55 : 0.25,
            }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            style={{
              background: isUnfurled
                ? "radial-gradient(ellipse 62% 66% at 50% 42%, rgba(212, 184, 138, 0.14) 0%, rgba(120, 96, 62, 0.05) 46%, transparent 74%)"
                : "radial-gradient(ellipse 56% 52% at 50% 48%, rgba(248, 248, 249, 0.06) 0%, transparent 70%)",
            }}
          />

          {/* Quiet floating atmospheric dust motes around the unfurled manuscript */}
          {isUnfurled && !reduce ? (
            <div
              className="pointer-events-none fixed inset-0 overflow-hidden"
              aria-hidden="true"
            >
              {AMBIENT_MOTES.map((mote) => (
                <span
                  key={mote.id}
                  className="swy-ambient-mote"
                  style={
                    {
                      left: mote.left,
                      top: mote.top,
                      width: `${mote.size}px`,
                      height: `${mote.size}px`,
                      "--mote-dx": mote.dx,
                      "--mote-dur": mote.dur,
                      "--mote-delay": mote.delay,
                      "--mote-alpha": mote.alpha,
                    } as CSSProperties
                  }
                />
              ))}
            </div>
          ) : null}

          {/* Full-scroll centering stage: Shore is centered; Unfurled parchment scrolls as one whole physical scroll */}
          <div
            className={`relative z-10 flex min-h-full w-full justify-center px-3 sm:px-6 md:px-8 ${
              isUnfurled
                ? "items-start pb-20 pt-3 sm:pb-28 sm:pt-5"
                : "items-center py-4 sm:py-8"
            }`}
            style={{
              paddingTop: isUnfurled
                ? "max(0.75rem, env(safe-area-inset-top, 0px))"
                : "max(1rem, env(safe-area-inset-top, 0px))",
              paddingBottom: isUnfurled
                ? "max(5rem, env(safe-area-inset-bottom, 0px))"
                : "max(1rem, env(safe-area-inset-bottom, 0px))",
            }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) handleCloseModal();
            }}
          >
            <motion.div
              ref={dialogRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-labelledby="drift-shore-heading"
              initial={
                reduce
                  ? false
                  : { opacity: 0, y: 16, scale: 0.96, filter: "blur(4px)" }
              }
              animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
              exit={
                reduce
                  ? { opacity: 0 }
                  : {
                      opacity: 0,
                      y: -8,
                      scale: 0.985,
                      transition: {
                        duration: 0.16,
                        ease: [0.22, 1, 0.36, 1],
                      },
                    }
              }
              transition={{
                duration: reduce ? 0 : 0.38,
                ease: [0.22, 1, 0.36, 1],
              }}
              className={`relative flex w-full flex-col outline-none ${
                isUnfurled ? "max-w-[740px]" : "max-w-[1060px]"
              }`}
              onMouseDown={(e) => e.stopPropagation()}
            >
              {/* Quiet modal top bar (sticks gracefully while reading the full-length parchment scroll) */}
              <div
                className={
                  isUnfurled
                    ? "sticky top-0 z-30 -mx-2 mb-4 flex items-center justify-between gap-4 bg-gradient-to-b from-[#050609]/92 via-[#050609]/72 to-transparent px-2 pb-4 pt-2 backdrop-blur-[2px]"
                    : "mb-3 flex items-start justify-between gap-4 sm:mb-4"
                }
              >
                {!isUnfurled ? (
                  <div className="min-w-0">
                    <p
                      className="text-[10px] uppercase tracking-[0.28em] text-[#F2F0ED]/45"
                      style={{ fontFamily: "var(--font-sans)" }}
                    >
                      {isEn ? "The Shore" : "潮退之後"}
                    </p>
                    <h2
                      id="drift-shore-heading"
                      className="mt-1.5 text-[1.25rem] font-normal leading-[1.3] tracking-[0.02em] text-[#F2F0ED] sm:text-[1.55rem]"
                      style={{ fontFamily: "var(--font-sans)" }}
                    >
                      {isEn
                        ? "Pick up one bottle from the shore."
                        : "在岸邊，拾起一支漂流瓶。"}
                    </h2>
                  </div>
                ) : (
                  <div className="flex items-center gap-4">
                    <h2 id="drift-shore-heading" className="sr-only">
                      {pickedProduct
                        ? `${productName(pickedProduct, locale)} — ${
                            isEn ? "Parchment Letter" : "瓶中羊皮紙信"
                          }`
                        : isEn
                          ? "Parchment Letter"
                          : "瓶中羊皮紙信"}
                    </h2>
                    <button
                      type="button"
                      onClick={handleBackToShore}
                      className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 text-[10.5px] uppercase tracking-[0.22em] text-[#F2F0ED]/72 transition-[color,transform] duration-150 ease-out hover:text-[#F2F0ED] active:scale-[0.96] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-white/70"
                      style={{ fontFamily: "var(--font-sans)" }}
                    >
                      <span aria-hidden="true">←</span>
                      <span>{isEn ? "Back to shore" : "回到岸邊"}</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleCloseModal}
                  aria-label={isEn ? "Close drift bottle popup" : "關閉漂流瓶彈窗"}
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 border border-white/15 bg-[#0A0C11]/75 px-3 text-[10px] uppercase tracking-[0.2em] text-[#F2F0ED]/82 backdrop-blur-sm transition-[background-color,border-color,color,transform] duration-150 ease-out hover:border-white/35 hover:bg-white/[0.12] hover:text-[#F2F0ED] active:scale-[0.96] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white/80"
                  style={{ fontFamily: "var(--font-sans)" }}
                >
                  <span className="hidden sm:inline">
                    {isEn ? "Close" : "關閉"}
                  </span>
                  <X size={15} strokeWidth={1.6} aria-hidden="true" />
                </button>
              </div>

              {/* ================================================================
                  Stage 1: Pure Monochrome Shoreline + Physical 3-Beat Ritual
                  Zero crosshair frames, zero misaligned white circles.
                 ================================================================ */}
              {!isUnfurled ? (
                <div className="flex flex-col">
                  <div
                    ref={shoreTiltRef}
                    onPointerMove={handleShorePointerMove}
                    onPointerLeave={resetShoreTilt}
                    className="swy-shore-tilt"
                  >
                    <div
                      ref={shoreCardRef}
                      className="swy-shore-tilt-card border border-white/14 bg-white/[0.03] p-1.5 shadow-[0_38px_100px_rgba(0,0,0,0.8)] sm:p-2.5"
                    >
                      <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#06070A]">
                        {/* Background Shoreline Photograph with Dolly-Zoom lock onto picked bottle */}
                        <motion.div
                          className="relative h-full w-full will-change-transform"
                          style={{
                            transformOrigin: activeSpot
                              ? `${activeSpot.x}% ${activeSpot.y}%`
                              : "50% 50%",
                          }}
                          animate={
                            isRitualInFlight && !reduce
                              ? {
                                  scale: 1.24,
                                  opacity: 0.14,
                                  filter: "blur(7px) brightness(0.36)",
                                }
                              : {
                                  scale: 1,
                                  opacity: 1,
                                  filter: "blur(0px) brightness(1)",
                                }
                          }
                          transition={{ duration: 0.62, ease: EDITORIAL_EASE }}
                        >
                          <img
                            src="/shore/drift-shore-35mm.webp"
                            alt={
                              isEn
                                ? "Eight clear glass message bottles resting on wet volcanic black sand"
                                : "八支玻璃漂流瓶散落在濕潤黑砂岸邊的黑白銀鹽攝影"
                            }
                            width={1344}
                            height={756}
                            className="block h-full w-full select-none object-cover object-center [filter:grayscale(0.92)_contrast(1.08)_brightness(0.92)]"
                            draggable={false}
                          />

                          {/* Dual-layer living tide light + moonlight reflection */}
                          <div
                            className="swy-shore-sheen pointer-events-none absolute inset-0"
                            aria-hidden="true"
                          />
                          <div
                            className="swy-tide-caustic pointer-events-none absolute inset-0"
                            aria-hidden="true"
                          />

                          {/* Cursor-tracked moonlight specular glare */}
                          <div className="swy-shore-glare" aria-hidden="true" />

                          {/* Pure Silver-Halide Moonlight Spotlight focusing gently onto the hovered bottle */}
                          <div
                            className="pointer-events-none absolute inset-0 transition-opacity duration-500"
                            style={{
                              opacity:
                                !isRitualInFlight && hoveredIdx !== null ? 1 : 0.35,
                              background:
                                !isRitualInFlight &&
                                hoveredIdx !== null &&
                                SHORE_HOTSPOTS[hoveredIdx]
                                  ? `radial-gradient(ellipse 145px 108px at ${SHORE_HOTSPOTS[hoveredIdx].x}% ${SHORE_HOTSPOTS[hoveredIdx].y}%, rgba(248, 248, 249, 0.18) 0%, rgba(248, 248, 249, 0.04) 36%, rgba(5, 6, 9, 0.66) 100%)`
                                  : "radial-gradient(ellipse 92% 88% at 50% 55%, transparent 56%, rgba(5, 6, 9, 0.44) 100%)",
                            }}
                            aria-hidden="true"
                          />

                          {/* Subtle expanding tide shockwave right when a bottle is picked */}
                          {shockwaveOrigin ? (
                            <span
                              key={shockwaveOrigin.key}
                              className="swy-pick-shockwave z-20"
                              style={{
                                left: `${shockwaveOrigin.x}%`,
                                top: `${shockwaveOrigin.y}%`,
                              }}
                              aria-hidden="true"
                            />
                          ) : null}

                          {/* 8 Clean Calibrated Bottle Hitboxes — Pure poetic typography + hairline light, ZERO crosshairs or circles */}
                          {phase === "shore"
                            ? SHORE_HOTSPOTS.map((spot, idx) => {
                                const isHovered = hoveredIdx === idx;
                                const isDiscovered =
                                  discoveredSpots.includes(idx);

                                return (
                                  <button
                                    key={spot.code}
                                    type="button"
                                    onMouseEnter={() => setHoveredIdx(idx)}
                                    onMouseLeave={() =>
                                      setHoveredIdx((cur) =>
                                        cur === idx ? null : cur
                                      )
                                    }
                                    onFocus={() => setHoveredIdx(idx)}
                                    onBlur={() =>
                                      setHoveredIdx((cur) =>
                                        cur === idx ? null : cur
                                      )
                                    }
                                    onClick={() => handlePickBottle(idx)}
                                    aria-label={
                                      isEn
                                        ? `Pick up bottle ${spot.code} from the shore`
                                        : `拾起岸邊第 ${spot.code} 支漂流瓶`
                                    }
                                    className="group absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer bg-transparent p-0 focus-visible:outline-1 focus-visible:outline-white/70"
                                    style={{
                                      left: `${spot.x}%`,
                                      top: `${spot.y}%`,
                                      width: `${spot.w}%`,
                                      height: `${spot.h}%`,
                                      minWidth: "44px",
                                      minHeight: "44px",
                                      zIndex: isHovered ? 30 : 15,
                                    }}
                                  >
                                    <span
                                      className={`pointer-events-none absolute left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5 whitespace-nowrap px-2.5 py-1 transition-[opacity,transform] duration-250 ease-out swy-tnum ${
                                        spot.labelBelow
                                          ? "top-[calc(100%+2px)]"
                                          : "bottom-[calc(100%+2px)]"
                                      } ${
                                        isHovered
                                          ? "translate-y-0 opacity-100"
                                          : "translate-y-1 opacity-0"
                                      }`}
                                      aria-hidden="true"
                                    >
                                      <span
                                        className="text-[10px] uppercase tracking-[0.24em] text-[#F8F8F9]"
                                        style={{
                                          fontFamily: "var(--font-sans)",
                                          textShadow:
                                            "0 2px 14px rgba(0, 0, 0, 0.96)",
                                        }}
                                      >
                                        {spot.code} —{" "}
                                        {isDiscovered
                                          ? isEn
                                            ? "Reopen letter"
                                            : "重展信箋"
                                          : isEn
                                            ? "Pick up bottle"
                                            : "拾起此瓶"}
                                      </span>
                                      <span
                                        className={`h-px bg-[#F8F8F9]/60 transition-[width,opacity] duration-300 ease-out ${
                                          isHovered
                                            ? "w-8 opacity-100"
                                            : "w-0 opacity-0"
                                        }`}
                                      />
                                    </span>
                                  </button>
                                );
                              })
                            : null}
                        </motion.div>

                        {/* 3D Physical 3-Beat Bottle Ritual Overlay */}
                        {isRitualInFlight ? (
                          <div
                            onClick={skipToUnfurl}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ")
                                skipToUnfurl();
                            }}
                            aria-label={isEn ? "Open letter now" : "立即展開紙卷"}
                            className="swy-ritual-stage absolute inset-0 z-30 flex cursor-pointer flex-col items-center justify-center overflow-hidden"
                          >
                            {/* Warm parchment ignition glow blooming right before unfurl */}
                            <motion.div
                              className="pointer-events-none absolute inset-0"
                              aria-hidden="true"
                              initial={{ opacity: 0, scale: 0.7 }}
                              animate={
                                phase === "extract"
                                  ? { opacity: 1, scale: 1.15 }
                                  : { opacity: 0.15, scale: 0.85 }
                              }
                              transition={{
                                duration: 0.65,
                                ease: [0.22, 1, 0.36, 1],
                              }}
                              style={{
                                background:
                                  "radial-gradient(circle 220px at 50% 46%, rgba(235, 212, 170, 0.24) 0%, rgba(190, 158, 108, 0.08) 46%, transparent 74%)",
                              }}
                            />

                            {/* Grounded contact shadow establishing real 3D height */}
                            <motion.div
                              className="pointer-events-none absolute bottom-[12%] h-6 w-36 rounded-full bg-black/75 blur-xl"
                              aria-hidden="true"
                              initial={{ scale: 1.35, opacity: 0 }}
                              animate={
                                phase === "extract"
                                  ? { scale: 0.65, opacity: 0 }
                                  : { scale: 0.92, opacity: 0.72 }
                              }
                              transition={{
                                duration: 0.56,
                                ease: [0.22, 1, 0.36, 1],
                              }}
                            />

                            {/* 3D Bottle & Parchment Assembly */}
                            <motion.div
                              className="relative -mt-4 aspect-[3/4] h-[74%] max-h-[430px] select-none sm:-mt-5 sm:h-[78%]"
                              style={{ transformStyle: "preserve-3d" }}
                              initial={{
                                y: 88,
                                rotateX: 16,
                                rotateZ: -11,
                                scale: 0.74,
                                opacity: 0,
                              }}
                              animate={{
                                y: 0,
                                rotateX: 0,
                                rotateZ: 0,
                                scale: 1,
                                opacity: 1,
                              }}
                              transition={{
                                duration: 0.58,
                                ease: [0.22, 1, 0.36, 1],
                              }}
                            >
                              {/* Scent vapor plume & cork dust particles emitted right at uncork */}
                              {phase === "uncork" || phase === "extract" ? (
                                <div
                                  className="pointer-events-none absolute inset-0 z-30"
                                  aria-hidden="true"
                                >
                                  <span className="swy-scent-wisp" />
                                  {CORK_PARTICLES.map((p) => (
                                    <motion.span
                                      key={p.id}
                                      className="absolute left-1/2 top-[15%] rounded-full"
                                      style={{
                                        width: `${p.size}px`,
                                        height: `${p.size}px`,
                                        backgroundColor: p.warm
                                          ? "rgba(244, 228, 198, 0.85)"
                                          : "rgba(248, 248, 249, 0.78)",
                                        boxShadow: p.warm
                                          ? "0 0 8px rgba(235, 208, 162, 0.65)"
                                          : "0 0 8px rgba(248, 248, 249, 0.5)",
                                      }}
                                      initial={{
                                        x: 0,
                                        y: 0,
                                        opacity: 0,
                                        scale: 0.4,
                                      }}
                                      animate={{
                                        x: p.dx,
                                        y: p.dy,
                                        opacity: [0, 0.92, 0],
                                        scale: [0.4, 1.15, 0.5],
                                      }}
                                      transition={{
                                        duration: p.dur,
                                        delay: p.delay,
                                        ease: [0.22, 1, 0.36, 1],
                                      }}
                                    />
                                  ))}
                                </div>
                              ) : null}

                              {/* Layer 1: Warm Antique Parchment Roll extracting & pivoting cleanly to horizontal */}
                              <motion.div
                                className="swy-rolled-letter absolute left-1/2 z-10 -translate-x-1/2"
                                style={{
                                  top: "40%",
                                  width: "10.6%",
                                  height: "43%",
                                  transformOrigin: "50% 50%",
                                }}
                                initial={{
                                  y: 0,
                                  rotateZ: -3.5,
                                  rotateX: 0,
                                  scaleX: 1,
                                  scaleY: 1,
                                  opacity: 0.96,
                                }}
                                animate={
                                  phase === "pickup"
                                    ? {
                                        y: 0,
                                        rotateZ: -3.5,
                                        rotateX: 0,
                                        scaleX: 1,
                                        scaleY: 1,
                                        opacity: 0.96,
                                      }
                                    : phase === "uncork"
                                      ? {
                                          y: -26,
                                          rotateZ: 0,
                                          rotateX: 0,
                                          scaleX: 1,
                                          scaleY: 1,
                                          opacity: 1,
                                        }
                                      : {
                                          y: "-24%",
                                          rotateZ: 90,
                                          rotateX: 10,
                                          scaleX: 1.12,
                                          scaleY: 2.55,
                                          opacity: 1,
                                        }
                                }
                                transition={{
                                  duration: phase === "extract" ? 0.72 : 0.46,
                                  ease: [0.22, 1, 0.36, 1],
                                }}
                              >
                                <motion.span
                                  className="swy-rolled-letter-twine absolute inset-x-[-1px] top-1/2 h-[3px] -translate-y-1/2"
                                  animate={{
                                    opacity: phase === "extract" ? 0 : 0.92,
                                    scaleX: phase === "extract" ? 1.8 : 1,
                                  }}
                                  transition={{ duration: 0.3, ease: "easeOut" }}
                                  aria-hidden="true"
                                />
                              </motion.div>

                              {/* Layer 2: True RGBA 35mm Studio Glass Bottle + Alpha-Masked Specular Sweep + DOF Exit */}
                              <motion.div
                                className="pointer-events-none relative z-20 h-full w-full overflow-hidden"
                                initial={{
                                  y: 0,
                                  opacity: 0.96,
                                  scale: 1,
                                  filter: "blur(0px)",
                                }}
                                animate={
                                  phase === "extract"
                                    ? {
                                        y: 118,
                                        opacity: 0,
                                        scale: 1.12,
                                        filter: "blur(6px)",
                                      }
                                    : {
                                        y: 0,
                                        opacity: 1,
                                        scale: 1,
                                        filter: "blur(0px)",
                                      }
                                }
                                transition={{
                                  duration: phase === "extract" ? 0.62 : 0.38,
                                  ease: [0.22, 1, 0.36, 1],
                                }}
                              >
                                <img
                                  src="/shore/drift-bottle-glass.webp"
                                  alt=""
                                  aria-hidden="true"
                                  className="block h-full w-full object-contain"
                                />
                                <div
                                  className="swy-glass-sweep-mask pointer-events-none absolute inset-0 overflow-hidden"
                                  aria-hidden="true"
                                >
                                  <span className="swy-glass-sweep absolute inset-y-[12%] left-0 w-[34%]" />
                                </div>
                              </motion.div>

                              {/* Layer 3: Cork Stopper with twist anticipation -> energetic rotational pop */}
                              <motion.div
                                className="swy-bottle-cork pointer-events-none absolute left-1/2 z-30 -translate-x-1/2"
                                style={{
                                  top: "13.2%",
                                  width: "11.4%",
                                  height: "6.4%",
                                }}
                                initial={{
                                  y: 0,
                                  rotateZ: 0,
                                  rotateX: 0,
                                  opacity: 0.96,
                                }}
                                animate={
                                  phase === "pickup"
                                    ? {
                                        y: 0,
                                        rotateZ: 0,
                                        rotateX: 0,
                                        opacity: 0.96,
                                      }
                                    : {
                                        y: [0, -7, -118],
                                        rotateZ: [0, -8, 28],
                                        rotateX: [0, 8, -22],
                                        opacity: [0.96, 1, 0],
                                      }
                                }
                                transition={{
                                  duration: 0.58,
                                  times: [0, 0.24, 1],
                                  ease: [0.22, 1, 0.36, 1],
                                }}
                                aria-hidden="true"
                              />
                            </motion.div>

                            <motion.p
                              key={phase}
                              initial={{ opacity: 0, y: 6, filter: "blur(3px)" }}
                              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                              transition={{
                                duration: 0.28,
                                ease: [0.22, 1, 0.36, 1],
                              }}
                              className="pointer-events-none absolute bottom-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10.5px] tracking-[0.22em] text-[#F2F0ED]/80 sm:bottom-5 sm:text-[11px]"
                              style={{ fontFamily: "var(--font-sans)" }}
                            >
                              {ritualCaption}
                            </motion.p>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {/* Quiet shoreline modal footer bar */}
                  <div
                    className="mt-3.5 flex flex-col items-start justify-between gap-2 text-[11px] tracking-[0.14em] text-[#F2F0ED]/52 sm:flex-row sm:items-center swy-tnum"
                    style={{ fontFamily: "var(--font-sans)" }}
                  >
                    <p>
                      {isRitualInFlight
                        ? isEn
                          ? "Tap anywhere to open immediately."
                          : "輕點畫面可立即展開紙卷。"
                        : isEn
                          ? "Eight bottles rest along the wet black sand. Select any bottle to unseal its parchment letter."
                          : "八支玻璃瓶落在潮線與黑砂之間，輕點任一支即可拔塞、展開瓶中羊皮紙信。"}
                    </p>

                    <div className="flex items-center gap-5">
                      {discoveredSpots.length > 0 ? (
                        <span className="text-[#F2F0ED]/45">
                          {discoveredSpots.length} / {SHORE_HOTSPOTS.length}
                        </span>
                      ) : null}

                      <button
                        type="button"
                        onClick={handleNewTide}
                        className="cursor-pointer border-b border-transparent pb-0.5 uppercase tracking-[0.2em] text-[#F2F0ED]/72 transition-[color,border-color,transform] duration-150 ease-out hover:border-[#F2F0ED]/60 hover:text-[#F2F0ED] active:scale-[0.96] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-white/70"
                      >
                        {isEn ? "New tide" : "重新漲潮"}
                      </button>
                    </div>
                  </div>
                </div>
              ) : pickedProduct && activeDetails ? (
                /* ==============================================================
                   Stage 2: Authentic Full-Length Physical Antique Parchment Scroll
                   The ENTIRE parchment (top paper roll + deckled torn-edge body
                   + full story + bottom paper roll) scrolls naturally together!
                   ============================================================== */
                <div className="swy-parchment-stage mx-auto w-full max-w-[690px]">
                  <motion.div
                    key={`scroll-${pickedProduct.id}-${pickedSpotIdx}`}
                    initial={
                      reduce
                        ? { opacity: 1 }
                        : {
                            opacity: 0.88,
                            rotateX: 9,
                            scaleX: 0.91,
                            y: 12,
                          }
                    }
                    animate={{ opacity: 1, rotateX: 0, scaleX: 1, y: 0 }}
                    transition={{
                      duration: reduce ? 0 : 0.72,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    style={{ transformOrigin: "50% 8%" }}
                    className="relative flex w-full flex-col"
                  >
                    {/* Physical Rolled Antique Parchment Top Cap (real rag-paper cylinder texture) */}
                    <div
                      className="relative z-20 -mx-2 sm:-mx-5"
                      aria-hidden="true"
                    >
                      <img
                        src="/shore/parchment-roll-top.webp"
                        alt=""
                        width={1100}
                        height={96}
                        draggable={false}
                        className="swy-parchment-roll-img"
                      />
                    </div>

                    {/* Full-Length Deckled Rag Parchment Sheet — unrolls vertically with zero internal box cutoff */}
                    <motion.div
                      ref={parchmentFrameRef}
                      onPointerMove={handleParchmentPointerMove}
                      onPointerLeave={handleParchmentPointerLeave}
                      onClick={() => {
                        if (!revealAllInk) setRevealAllInk(true);
                      }}
                      initial={
                        reduce
                          ? false
                          : { clipPath: "inset(0% 0% 92% 0%)" }
                      }
                      animate={{ clipPath: "inset(0% 0% 0% 0%)" }}
                      transition={{
                        duration: reduce ? 0 : 1.05,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="swy-parchment-frame swy-parchment-sheet relative z-10 -my-5 px-8 py-14 sm:-my-7 sm:px-16 sm:py-20 md:px-20"
                      aria-label={
                        isEn
                          ? `Drifting parchment letter for ${pickedProduct.name}`
                          : `${pickedProduct.name} 的漂流瓶羊皮紙故事`
                      }
                    >
                      {/* Warm candlelight glare reacting softly to cursor */}
                      <div
                        className="swy-parchment-candle-glare"
                        aria-hidden="true"
                      />

                      <article className="relative z-10 mx-auto max-w-[29rem]">
                        {/* Staggered Poetic Letterhead — Ink Bloom Title + Sweeping Subtitle */}
                        <div className="text-center">
                          <InkBleedBlock
                            as="p"
                            scrollRootRef={modalScrollRef}
                            initialDelayMs={180}
                            instant={revealAllInk}
                            reduce={reduce}
                            className="text-[10.5px] uppercase tracking-[0.34em] text-[#664F37] swy-tnum"
                            style={{ fontFamily: "var(--font-sans)" }}
                          >
                            {isEn
                              ? `NO. ${activeDetails.code}`
                              : `NO. ${activeDetails.code} · 瓶中手札`}
                          </InkBleedBlock>

                          <InkBleedBlock
                            as="h3"
                            variant="title"
                            scrollRootRef={modalScrollRef}
                            initialDelayMs={320}
                            instant={revealAllInk}
                            reduce={reduce}
                            className="mt-4 text-[1.95rem] font-normal leading-[1.22] tracking-[0.03em] text-[#1A1109] text-balance sm:text-[2.45rem]"
                            style={{ fontFamily: "var(--font-serif)" }}
                          >
                            {productName(pickedProduct, locale)}
                          </InkBleedBlock>

                          {activeDetails.family ? (
                            <InkBleedBlock
                              as="p"
                              scrollRootRef={modalScrollRef}
                              initialDelayMs={500}
                              instant={revealAllInk}
                              reduce={reduce}
                              className="mt-2.5 text-[11px] tracking-[0.2em] text-[#644D36]"
                              style={{ fontFamily: "var(--font-sans)" }}
                            >
                              {activeDetails.family}
                            </InkBleedBlock>
                          ) : null}

                          {activeDetails.descriptor ? (
                            <InkBleedBlock
                              as="p"
                              scrollRootRef={modalScrollRef}
                              initialDelayMs={650}
                              instant={revealAllInk}
                              reduce={reduce}
                              className="mx-auto mt-7 max-w-[24rem] text-[0.96rem] italic leading-[1.9] text-[#352617] text-pretty sm:text-[1.02rem]"
                              style={{ fontFamily: "var(--font-serif)" }}
                            >
                              「{activeDetails.descriptor}」
                            </InkBleedBlock>
                          ) : null}

                          <InkBleedBlock
                            as="p"
                            scrollRootRef={modalScrollRef}
                            initialDelayMs={800}
                            instant={revealAllInk}
                            reduce={reduce}
                            className="mt-8 select-none text-[12px] tracking-[0.55em] text-[#6E563D]/70"
                          >
                            · · ·
                          </InkBleedBlock>
                        </div>

                        {/* Full Story Lead Intro — Directional Capillary Ink Sweep */}
                        <div
                          className="mt-9 space-y-6 text-[15.5px] leading-[2.12] tracking-[0.02em] text-[#1C130B] sm:text-[16px]"
                          style={{ fontFamily: "var(--font-serif)" }}
                        >
                          {activeDetails.introParagraphs.map(
                            (paragraph, idx) => (
                              <InkBleedBlock
                                key={`${pickedProduct.id}-intro-${idx}`}
                                scrollRootRef={modalScrollRef}
                                initialDelayMs={
                                  idx < 4 ? 920 + idx * 310 : undefined
                                }
                                instant={revealAllInk}
                                reduce={reduce}
                                className="text-pretty"
                              >
                                {paragraph}
                              </InkBleedBlock>
                            )
                          )}
                        </div>

                        {/* Quiet breathing break between intro and full letter body */}
                        {activeDetails.introParagraphs.length > 0 &&
                        activeDetails.bodyParagraphs.length > 0 ? (
                          <InkBleedBlock
                            as="div"
                            scrollRootRef={modalScrollRef}
                            initialDelayMs={
                              activeDetails.introParagraphs.length <= 3
                                ? 920 +
                                  activeDetails.introParagraphs.length * 310
                                : undefined
                            }
                            instant={revealAllInk}
                            reduce={reduce}
                            className="my-8 flex items-center justify-center"
                          >
                            <span
                              className="block h-px w-8 bg-[#4E3924]/35"
                              aria-hidden="true"
                            />
                          </InkBleedBlock>
                        ) : null}

                        {/* Complete Full Story Body (100% preserved, directional ink-bleed as whole scroll moves) */}
                        <div
                          className="space-y-6 text-[15px] leading-[2.15] tracking-[0.02em] text-[#2B1F14] sm:text-[15.5px]"
                          style={{ fontFamily: "var(--font-serif)" }}
                        >
                          {activeDetails.bodyParagraphs.map(
                            (paragraph, bIdx) => {
                              const globalIdx =
                                activeDetails.introParagraphs.length + bIdx;
                              const isNearEnd =
                                bIdx >= activeDetails.bodyParagraphs.length - 3;
                              const isPoeticClosingLine =
                                isNearEnd &&
                                (isEn
                                  ? paragraph.length <= 72
                                  : paragraph.length <= 26);

                              return (
                                <InkBleedBlock
                                  key={`${pickedProduct.id}-body-${bIdx}`}
                                  scrollRootRef={modalScrollRef}
                                  initialDelayMs={
                                    globalIdx < 4
                                      ? 920 + globalIdx * 310
                                      : undefined
                                  }
                                  instant={revealAllInk}
                                  reduce={reduce}
                                  className={
                                    isPoeticClosingLine
                                      ? "pt-2 text-[#1A1109] text-pretty"
                                      : "text-pretty"
                                  }
                                >
                                  {paragraph}
                                </InkBleedBlock>
                              );
                            }
                          )}
                        </div>

                        {/* Letter Signature & Single Primary Action */}
                        <InkBleedBlock
                          as="div"
                          scrollRootRef={modalScrollRef}
                          instant={revealAllInk}
                          reduce={reduce}
                          className="mt-14 pt-4"
                        >
                          <div className="text-right">
                            <p
                              className="text-[12.5px] tracking-[0.18em] text-[#322316]"
                              style={{ fontFamily: "var(--font-serif)" }}
                            >
                              — SWY · {isEn ? "Tidal Archive" : "潮汐檔案"}
                            </p>

                            {activeDetails.notesList.length > 0 ? (
                              <p
                                className="mt-2.5 text-[11px] leading-[1.7] tracking-[0.1em] text-[#5F4933]"
                                style={{ fontFamily: "var(--font-sans)" }}
                              >
                                {activeDetails.notesList.join(" · ")}
                              </p>
                            ) : null}
                          </div>

                          <div className="mt-11 flex flex-col items-center gap-4 pb-2">
                            <LocalizedLink
                              to={ROUTES.product(pickedProduct.id)}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCloseModal();
                              }}
                              className="swy-story-cta inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 border border-[#241A11] bg-[#241A11] px-8 py-3 text-[11px] font-medium uppercase tracking-[0.24em] text-[#F3E7D3] shadow-[0_10px_24px_rgba(36,26,17,0.28)] hover:bg-[#160F09] sm:w-auto sm:min-w-[230px]"
                              style={{ fontFamily: "var(--font-sans)" }}
                            >
                              <span>
                                {isEn ? "Step into the story" : "走進故事中"}
                              </span>
                              <span
                                className="swy-story-cta-arrow"
                                aria-hidden="true"
                              >
                                →
                              </span>
                            </LocalizedLink>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleBackToShore();
                              }}
                              className="inline-flex min-h-[42px] cursor-pointer items-center justify-center px-4 py-2 text-[10.5px] tracking-[0.2em] text-[#543F2C] underline decoration-[#4A3622]/40 underline-offset-[6px] transition-[color,text-decoration-color,transform] duration-150 ease-out hover:text-[#1A1109] hover:decoration-[#1A1109] active:scale-[0.96]"
                              style={{ fontFamily: "var(--font-sans)" }}
                            >
                              {isEn
                                ? "Roll back & pick another"
                                : "捲回瓶中，再拾一支"}
                            </button>
                          </div>
                        </InkBleedBlock>
                      </article>
                    </motion.div>

                    {/* Physical Rolled Antique Parchment Bottom Cap (scrolls naturally at the end of the letter) */}
                    <div
                      className="relative z-20 -mx-2 sm:-mx-5"
                      aria-hidden="true"
                    >
                      <img
                        src="/shore/parchment-roll-bottom.webp"
                        alt=""
                        width={1100}
                        height={96}
                        draggable={false}
                        className="swy-parchment-roll-img"
                      />
                    </div>
                  </motion.div>

                  {/* Floating subtle scroll hint at viewport bottom — disappears as soon as reader begins scrolling the parchment */}
                  <AnimatePresence>
                    {showScrollCue ? (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 4 }}
                        transition={{ duration: 0.24 }}
                        className="pointer-events-none fixed bottom-4 left-1/2 z-30 -translate-x-1/2"
                        aria-hidden="true"
                      >
                        <span
                          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#08090D]/78 px-4 py-1.5 text-[10.5px] tracking-[0.22em] text-[#F2F0ED]/78 shadow-[0_8px_24px_rgba(0,0,0,0.55)] backdrop-blur-md"
                          style={{ fontFamily: "var(--font-sans)" }}
                        >
                          {isEn
                            ? "Scroll down to unroll the full letter ↓"
                            : "向下捲動展開整卷信箋 ↓"}
                        </span>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </div>
              ) : null}
            </motion.div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
