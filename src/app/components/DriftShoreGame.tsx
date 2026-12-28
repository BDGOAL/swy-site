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
 * Pure silver-halide moonlight focus — zero crosshairs or artificial rings.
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

const CHAPTER_WORDS = [
  "ONE",
  "TWO",
  "THREE",
  "FOUR",
  "FIVE",
  "SIX",
  "SEVEN",
  "EIGHT",
] as const;

const CHAPTER_ZH = ["一", "二", "三", "四", "五", "六", "七", "八"] as const;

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
 * Crisp directional letterpress ink-develop block rooted at the full-modal scroller
 * so paragraphs absorb naturally into the uncoated book paper as the entire leaf scrolls.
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
      !reduce && !instant && isInitial ? `${initialDelayMs}ms` : "60ms",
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
 * Cohesive SWY 4-beat tactile ritual (35mm darkroom -> tidal bottle -> hardcover book leaf):
 *   shore   -> 8 bottles on wet black sand with gentle 35mm lens pan & non-spoiler scent whisper
 *   pickup  -> darkroom shutter exposure + bottle lifts upright with alpha-masked silver glass glint
 *   uncork  -> cork loosens with tactile wiggle then pulls free, releasing 3 silk vapor plumes
 *   extract -> twine unties, cotton letter emerges & blooms into warm paper exposure
 *   unfurl  -> hardcover book leaf flattens from rolled memory shadow & scrolls as one whole page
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
  const shoreStageRef = useRef<HTMLDivElement>(null);
  const shorePanRef = useRef<HTMLDivElement>(null);
  const parchmentFrameRef = useRef<HTMLDivElement>(null);
  const readingThreadRef = useRef<HTMLSpanElement>(null);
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
  const [isClosingLeaf, setIsClosingLeaf] = useState(false);
  const [shutterOrigin, setShutterOrigin] = useState<{
    x: number;
    y: number;
    key: number;
  } | null>(null);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  // Preload shoreline + glass bottle + uncoated literary book paper texture
  useEffect(() => {
    const assets = [
      "/shore/drift-shore-35mm.webp",
      "/shore/drift-bottle-glass.webp",
      "/shore/book-paper-texture.webp",
    ];
    assets.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
    return clearAllTimers;
  }, [clearAllTimers]);

  const resetShorePan = useCallback(() => {
    const stage = shoreStageRef.current;
    const pan = shorePanRef.current;
    if (stage) stage.classList.remove("is-hover");
    if (pan) {
      pan.classList.remove("is-tracking");
      pan.style.setProperty("--lens-x", "0px");
      pan.style.setProperty("--lens-y", "0px");
    }
  }, []);

  // Subtle 35mm darkroom camera lens pan & moonlight aperture tracking (zero re-renders)
  const handleShorePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (reduce || phase !== "shore" || e.pointerType === "touch") return;
      const stage = shoreStageRef.current;
      const pan = shorePanRef.current;
      if (!stage || !pan) return;
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      const MAX_PAN_X = 11;
      const MAX_PAN_Y = 6;
      stage.classList.add("is-hover");
      pan.classList.add("is-tracking");
      pan.style.setProperty("--lens-x", `${((0.5 - px) * MAX_PAN_X * 2).toFixed(2)}px`);
      pan.style.setProperty("--lens-y", `${((0.5 - py) * MAX_PAN_Y * 2).toFixed(2)}px`);
      stage.style.setProperty("--shore-gx", `${(px * 100).toFixed(1)}%`);
      stage.style.setProperty("--shore-gy", `${(py * 100).toFixed(1)}%`);
    },
    [reduce, phase]
  );

  // Subtle natural window-light sheen tracking cursor across the book page (zero re-renders)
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
    resetShorePan();
    closeShoreModal();
  }, [clearAllTimers, resetShorePan, closeShoreModal]);

  // Reset ritual cleanly whenever modal closes so reopening always starts on the quiet shore
  useEffect(() => {
    if (!isOpen) {
      clearAllTimers();
      resetShorePan();
      setPhase("shore");
      setHoveredIdx(null);
      setRevealAllInk(false);
      setShowScrollCue(true);
      setIsClosingLeaf(false);
      setShutterOrigin(null);
    }
  }, [isOpen, clearAllTimers, resetShorePan]);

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

  // Drive the 1px editorial reading-progress ink thread & scroll cue on whole-modal scroll
  useEffect(() => {
    const scroller = modalScrollRef.current;
    if (!scroller) return;

    scroller.scrollTop = 0;
    if (readingThreadRef.current) {
      readingThreadRef.current.style.transform = "scaleX(0)";
    }
    if (phase !== "unfurl") return;

    let rafId = 0;

    const updateReadingState = () => {
      const maxScroll = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
      const progress = Math.min(1, Math.max(0, scroller.scrollTop / maxScroll));
      const remaining = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
      setShowScrollCue(remaining > 140 && scroller.scrollTop < 120);

      if (readingThreadRef.current) {
        readingThreadRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
      }
    };

    const onScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateReadingState);
    };

    rafId = requestAnimationFrame(updateReadingState);
    const settledTimer = window.setTimeout(updateReadingState, 750);
    scroller.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(settledTimer);
      scroller.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [phase, pickedSpotIdx, locale]);

  // Graceful page-turn close transition back to the black-sand shore
  const handleBackToShore = useCallback(() => {
    clearAllTimers();
    resetShorePan();
    if (phase === "unfurl" && !reduce) {
      setIsClosingLeaf(true);
      const t = window.setTimeout(() => {
        setIsClosingLeaf(false);
        setPhase("shore");
        setHoveredIdx(null);
        setRevealAllInk(false);
        setShowScrollCue(true);
        setShutterOrigin(null);
        if (modalScrollRef.current) modalScrollRef.current.scrollTop = 0;
      }, 220);
      timersRef.current = [t];
      return;
    }

    setIsClosingLeaf(false);
    setPhase("shore");
    setHoveredIdx(null);
    setRevealAllInk(false);
    setShowScrollCue(true);
    setShutterOrigin(null);
    if (modalScrollRef.current) modalScrollRef.current.scrollTop = 0;
  }, [clearAllTimers, resetShorePan, phase, reduce]);

  const skipToUnfurl = useCallback(() => {
    clearAllTimers();
    setPhase("unfurl");
  }, [clearAllTimers]);

  const handlePickBottle = useCallback(
    (spotIdx: number) => {
      if (phase !== "shore") return;
      clearAllTimers();
      resetShorePan();
      setPickedSpotIdx(spotIdx);
      setHoveredIdx(spotIdx);
      setRevealAllInk(false);
      setShowScrollCue(true);
      setIsClosingLeaf(false);
      setDiscoveredSpots((prev) =>
        prev.includes(spotIdx) ? prev : [...prev, spotIdx]
      );

      const spot = SHORE_HOTSPOTS[spotIdx];
      if (spot && !reduce) {
        setShutterOrigin({ x: spot.x, y: spot.y, key: Date.now() });
      }

      if (reduce) {
        setPhase("unfurl");
        return;
      }

      setPhase("pickup");

      const t1 = window.setTimeout(() => {
        setPhase("uncork");
      }, 540);

      const t2 = window.setTimeout(() => {
        setPhase("extract");
      }, 1220);

      const t3 = window.setTimeout(() => {
        setPhase("unfurl");
      }, 1940);

      timersRef.current = [t1, t2, t3];
    },
    [phase, clearAllTimers, resetShorePan, reduce]
  );

  const handleNewTide = useCallback(() => {
    clearAllTimers();
    resetShorePan();
    setPhase("shore");
    setHoveredIdx(null);
    setPickedSpotIdx(null);
    setDiscoveredSpots([]);
    setRevealAllInk(false);
    setIsClosingLeaf(false);
    setShutterOrigin(null);
    setTideMapping((prev) => shuffleProducts(prev));
  }, [clearAllTimers, resetShorePan]);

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
      chapterWord: CHAPTER_WORDS[pickedSpotIdx] ?? "ONE",
      chapterZh: CHAPTER_ZH[pickedSpotIdx] ?? "一",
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
        : `正從潮線拾起漂流瓶 ${code}…`;
    }
    if (phase === "uncork") {
      return isEn
        ? "Easing the cork — a first breath of scent escapes…"
        : "輕旋木塞，一縷氣味隨潮氣散出…";
    }
    if (phase === "extract") {
      return isEn
        ? "Unfolding the letter sealed inside…"
        : "展開瓶中封存的書頁…";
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
            duration: reduce ? 0 : 0.34,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="swy-keep-dark swy-modal-scroller fixed inset-0 z-[115] overflow-y-auto bg-[#050609]/92 backdrop-blur-[12px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) handleCloseModal();
          }}
        >
          {/* Quiet darkroom ambient glow (no fantasy floating sparkle dots) */}
          <motion.div
            className="pointer-events-none fixed inset-0"
            aria-hidden="true"
            animate={{
              opacity: isUnfurled ? 1 : isRitualInFlight ? 0.55 : 0.25,
            }}
            transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
            style={{
              background: isUnfurled
                ? "radial-gradient(ellipse 62% 66% at 48% 36%, rgba(232, 224, 210, 0.1) 0%, rgba(140, 128, 112, 0.03) 48%, transparent 76%)"
                : "radial-gradient(ellipse 56% 52% at 50% 48%, rgba(248, 248, 249, 0.05) 0%, transparent 70%)",
            }}
          />

          {/* Full-scroll stage: Shore centered; Book leaf scrolls as one complete continuous page */}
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
                  : { opacity: 0, y: 14, scale: 0.97, filter: "blur(3px)" }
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
                isUnfurled ? "max-w-[700px]" : "max-w-[1060px]"
              }`}
              onMouseDown={(e) => e.stopPropagation()}
            >
              {/* Quiet modal top bar + 1px editorial reading ink thread when reading the chapter */}
              <div
                className={
                  isUnfurled
                    ? "sticky top-0 z-30 -mx-2 mb-5 flex flex-col bg-gradient-to-b from-[#050609]/92 via-[#050609]/76 to-transparent px-2 pb-3 pt-2 backdrop-blur-[3px]"
                    : "mb-3 flex items-start justify-between gap-4 sm:mb-4"
                }
              >
                <div className="flex w-full items-start justify-between gap-4">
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
                              isEn ? "Bottle Chapter" : "瓶中物語書頁"
                            }`
                          : isEn
                            ? "Bottle Chapter"
                            : "瓶中物語書頁"}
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
                    aria-label={
                      isEn ? "Close drift bottle popup" : "關閉漂流瓶彈窗"
                    }
                    className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 border border-white/15 bg-[#0A0C11]/75 px-3 text-[10px] uppercase tracking-[0.2em] text-[#F2F0ED]/82 backdrop-blur-sm transition-[background-color,border-color,color,transform] duration-150 ease-out hover:border-white/35 hover:bg-white/[0.12] hover:text-[#F2F0ED] active:scale-[0.96] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white/80"
                    style={{ fontFamily: "var(--font-sans)" }}
                  >
                    <span className="hidden sm:inline">
                      {isEn ? "Close" : "關閉"}
                    </span>
                    <X size={15} strokeWidth={1.6} aria-hidden="true" />
                  </button>
                </div>

                {/* Hairline 1px editorial bookmark ink thread tracking chapter reading progress */}
                {isUnfurled ? (
                  <div
                    className="mt-2.5 h-px w-full overflow-hidden bg-white/[0.08]"
                    aria-hidden="true"
                  >
                    <span
                      ref={readingThreadRef}
                      className="block h-full w-full origin-left bg-[#ECE4D6]/65 will-change-transform"
                      style={{ transform: "scaleX(0)" }}
                    />
                  </div>
                ) : null}
              </div>

              {/* ================================================================
                  Stage 1: 35mm Silver-Halide Shoreline + Darkroom Bottle Ritual
                 ================================================================ */}
              {!isUnfurled ? (
                <div className="flex flex-col">
                  <div
                    ref={shoreStageRef}
                    onPointerMove={handleShorePointerMove}
                    onPointerLeave={resetShorePan}
                    className="swy-shore-stage border border-white/14 bg-white/[0.03] p-1.5 shadow-[0_38px_100px_rgba(0,0,0,0.8)] sm:p-2.5"
                  >
                    <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#06070A]">
                      {/* Gentle 35mm darkroom camera lens pan wrapper */}
                      <div
                        ref={shorePanRef}
                        className="swy-shore-lens-pan h-full w-full"
                      >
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
                                  opacity: 0.12,
                                  filter: "blur(7px) brightness(0.34)",
                                }
                              : {
                                  scale: 1,
                                  opacity: 1,
                                  filter: "blur(0px) brightness(1)",
                                }
                          }
                          transition={{ duration: 0.64, ease: EDITORIAL_EASE }}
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

                          {/* Dual-layer living tide breath */}
                          <div
                            className="swy-shore-sheen pointer-events-none absolute inset-0"
                            aria-hidden="true"
                          />
                          <div
                            className="swy-tide-caustic pointer-events-none absolute inset-0"
                            aria-hidden="true"
                          />

                          {/* Soft silver-halide moonlight aperture following visitor's gaze */}
                          <div className="swy-shore-glare" aria-hidden="true" />

                          {/* Pure Moonlight Darkroom Focus isolating the hovered bottle */}
                          <div
                            className="pointer-events-none absolute inset-0 transition-opacity duration-500"
                            style={{
                              opacity:
                                !isRitualInFlight && hoveredIdx !== null
                                  ? 1
                                  : 0.35,
                              background:
                                !isRitualInFlight &&
                                hoveredIdx !== null &&
                                SHORE_HOTSPOTS[hoveredIdx]
                                  ? `radial-gradient(ellipse 148px 108px at ${SHORE_HOTSPOTS[hoveredIdx].x}% ${SHORE_HOTSPOTS[hoveredIdx].y}%, rgba(248, 248, 249, 0.18) 0%, rgba(248, 248, 249, 0.04) 36%, rgba(5, 6, 9, 0.68) 100%)`
                                  : "radial-gradient(ellipse 92% 88% at 50% 55%, transparent 56%, rgba(5, 6, 9, 0.44) 100%)",
                            }}
                            aria-hidden="true"
                          />

                          {/* Darkroom silver-halide shutter exposure bloom on bottle pick */}
                          {shutterOrigin ? (
                            <span
                              key={shutterOrigin.key}
                              className="swy-shutter-bloom z-20"
                              style={
                                {
                                  "--pick-x": `${shutterOrigin.x}%`,
                                  "--pick-y": `${shutterOrigin.y}%`,
                                } as CSSProperties
                              }
                              aria-hidden="true"
                            />
                          ) : null}

                          {/* 8 Clean Calibrated Bottle Hitboxes with non-spoiler Scent Family Whisper */}
                          {phase === "shore"
                            ? SHORE_HOTSPOTS.map((spot, idx) => {
                                const isHovered = hoveredIdx === idx;
                                const isDiscovered =
                                  discoveredSpots.includes(idx);
                                const mappedProduct = tideMapping[idx];
                                const scentWhisper = mappedProduct
                                  ? productTheme(mappedProduct, locale)
                                  : "";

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
                                      className={`pointer-events-none absolute left-1/2 flex -translate-x-1/2 flex-col items-center gap-1 whitespace-nowrap px-2.5 py-1 transition-[opacity,transform] duration-300 ease-out swy-tnum ${
                                        spot.labelBelow
                                          ? "top-[calc(100%+2px)]"
                                          : "bottom-[calc(100%+2px)]"
                                      } ${
                                        isHovered
                                          ? "translate-y-0 opacity-100"
                                          : "translate-y-1.5 opacity-0"
                                      }`}
                                      aria-hidden="true"
                                    >
                                      <span
                                        className="text-[10px] uppercase tracking-[0.26em] text-[#F8F8F9]"
                                        style={{
                                          fontFamily: "var(--font-sans)",
                                          textShadow:
                                            "0 2px 14px rgba(0, 0, 0, 0.96)",
                                        }}
                                      >
                                        NO. {spot.code} —{" "}
                                        {isDiscovered
                                          ? isEn
                                            ? "Reopen"
                                            : "重讀此章"
                                          : isEn
                                            ? "Pick up"
                                            : "拾起此瓶"}
                                      </span>
                                      {scentWhisper ? (
                                        <span
                                          className="text-[10.5px] italic tracking-[0.06em] text-[#ECE4D6]/82"
                                          style={{
                                            fontFamily: "var(--font-serif)",
                                            textShadow:
                                              "0 1px 12px rgba(0, 0, 0, 0.95)",
                                          }}
                                        >
                                          {scentWhisper}
                                        </span>
                                      ) : null}
                                      <span
                                        className={`mt-0.5 h-px bg-[#F8F8F9]/55 transition-[width,opacity] duration-350 ease-out ${
                                          isHovered
                                            ? "w-7 opacity-100"
                                            : "w-0 opacity-0"
                                        }`}
                                      />
                                    </span>
                                  </button>
                                );
                              })
                            : null}
                        </motion.div>
                      </div>

                      {/* ======================================================
                          3-Beat Darkroom Bottle Ritual
                          Lift -> Uncork (wiggle + 3 silk vapor plumes) -> Paper Exposure Bloom
                         ====================================================== */}
                      {isRitualInFlight ? (
                        <div
                          onClick={skipToUnfurl}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ")
                              skipToUnfurl();
                          }}
                          aria-label={isEn ? "Open chapter now" : "立即展開書頁"}
                          className="swy-ritual-stage absolute inset-0 z-30 flex cursor-pointer flex-col items-center justify-center overflow-hidden"
                        >
                          {/* Silver-halide warm paper exposure bloom right before book leaf appears */}
                          <motion.div
                            className="pointer-events-none absolute inset-0"
                            aria-hidden="true"
                            initial={{ opacity: 0, scale: 0.75 }}
                            animate={
                              phase === "extract"
                                ? { opacity: 1, scale: 1.25 }
                                : { opacity: 0.14, scale: 0.85 }
                            }
                            transition={{
                              duration: 0.72,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            style={{
                              background:
                                "radial-gradient(ellipse 68% 72% at 50% 48%, rgba(236, 228, 214, 0.34) 0%, rgba(214, 204, 188, 0.1) 46%, transparent 76%)",
                            }}
                          />

                          {/* Grounded darkroom contact shadow */}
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

                          {/* 3D Bottle & Cotton-Paper Assembly */}
                          <motion.div
                            className="relative -mt-4 aspect-[3/4] h-[74%] max-h-[430px] select-none sm:-mt-5 sm:h-[78%]"
                            style={{ transformStyle: "preserve-3d" }}
                            initial={{
                              y: 86,
                              rotateX: 14,
                              rotateZ: -9,
                              scale: 0.76,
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
                            {/* 3 Organic Silk Perfume Vapor Plumes drifting out of the uncorked neck */}
                            {phase === "uncork" || phase === "extract" ? (
                              <div
                                className="pointer-events-none absolute inset-0 z-30"
                                aria-hidden="true"
                              >
                                <span className="swy-vapor-ribbon swy-vapor-ribbon--a" />
                                <span className="swy-vapor-ribbon swy-vapor-ribbon--b" />
                                <span className="swy-vapor-ribbon swy-vapor-ribbon--c" />
                              </div>
                            ) : null}

                            {/* Layer 1: Rolled Ivory Cotton Letter emerging and blooming smoothly toward page width */}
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
                                scaleX: 1,
                                scaleY: 1,
                                opacity: 0.96,
                              }}
                              animate={
                                phase === "pickup"
                                  ? {
                                      y: 0,
                                      rotateZ: -3.5,
                                      scaleX: 1,
                                      scaleY: 1,
                                      opacity: 0.96,
                                    }
                                  : phase === "uncork"
                                    ? {
                                        y: -24,
                                        rotateZ: 0,
                                        scaleX: 1,
                                        scaleY: 1,
                                        opacity: 1,
                                      }
                                    : {
                                        // Rises out of the glass neck and begins opening outward into the book leaf
                                        y: "-32%",
                                        rotateZ: 0,
                                        scaleX: 4.8,
                                        scaleY: 1.55,
                                        opacity: 0.92,
                                      }
                              }
                              transition={{
                                duration: phase === "extract" ? 0.72 : 0.48,
                                ease: [0.22, 1, 0.36, 1],
                              }}
                            >
                              <motion.span
                                className="swy-rolled-letter-twine absolute inset-x-[-1px] top-1/2 h-[3px] -translate-y-1/2"
                                animate={{
                                  opacity: phase === "extract" ? 0 : 0.92,
                                  scaleX: phase === "extract" ? 1.6 : 1,
                                }}
                                transition={{ duration: 0.28, ease: "easeOut" }}
                                aria-hidden="true"
                              />
                            </motion.div>

                            {/* Layer 2: True RGBA 35mm Glass Bottle + Alpha-Masked Specular Glint + DOF Exit */}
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
                                      y: 122,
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

                            {/* Layer 3: Cork Stopper with realistic twist-loosen wiggle then upward release */}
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
                                      y: [0, -3, -9, -120],
                                      rotateZ: [0, -6, 5, 24],
                                      rotateX: [0, 6, -4, -20],
                                      opacity: [0.96, 1, 1, 0],
                                    }
                              }
                              transition={{
                                duration: 0.66,
                                times: [0, 0.18, 0.36, 1],
                                ease: [0.22, 1, 0.36, 1],
                              }}
                              aria-hidden="true"
                            />
                          </motion.div>

                          <motion.p
                            key={phase}
                            initial={{ opacity: 0, y: 5, filter: "blur(2.5px)" }}
                            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                            transition={{
                              duration: 0.28,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            className="pointer-events-none absolute bottom-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10.5px] tracking-[0.2em] text-[#F2F0ED]/80 sm:bottom-5 sm:text-[11px]"
                            style={{ fontFamily: "var(--font-sans)" }}
                          >
                            {ritualCaption}
                          </motion.p>
                        </div>
                      ) : null}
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
                          : "輕點畫面可立即展開書頁。"
                        : isEn
                          ? "Eight bottles rest along the wet black sand. Select any bottle to unseal its chapter."
                          : "八支玻璃瓶落在潮線與黑砂之間，輕點任一支即可拔塞、展讀瓶中物語。"}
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
                   Stage 2: Classic Literary Book Leaf / Archival Cotton Letter
                   Flattens smoothly from rolled-paper memory, scrolls as one whole page,
                   with crisp letterpress ink develop, interactive scent notes & page-turn exit
                   ============================================================== */
                <div className="swy-parchment-stage mx-auto w-full max-w-[660px]">
                  <motion.div
                    key={`leaf-${pickedProduct.id}-${pickedSpotIdx}`}
                    initial={
                      reduce
                        ? { opacity: 1 }
                        : {
                            opacity: 0.72,
                            rotateX: 10,
                            rotateY: -1.8,
                            scaleX: 0.9,
                            scaleY: 0.94,
                            y: 26,
                          }
                    }
                    animate={
                      isClosingLeaf
                        ? {
                            opacity: 0,
                            rotateY: 7,
                            x: 24,
                            scale: 0.97,
                            transition: {
                              duration: 0.21,
                              ease: [0.22, 1, 0.36, 1],
                            },
                          }
                        : {
                            opacity: 1,
                            rotateX: 0,
                            rotateY: 0,
                            scaleX: 1,
                            scaleY: 1,
                            x: 0,
                            y: 0,
                          }
                    }
                    transition={{
                      duration: reduce ? 0 : 0.82,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    style={{ transformOrigin: "50% 16%" }}
                    className="relative flex w-full flex-col"
                  >
                    <div
                      ref={parchmentFrameRef}
                      onPointerMove={handleParchmentPointerMove}
                      onPointerLeave={handleParchmentPointerLeave}
                      onClick={() => {
                        if (!revealAllInk) setRevealAllInk(true);
                      }}
                      className="swy-parchment-frame swy-book-leaf relative z-10 overflow-hidden px-8 py-16 sm:px-16 sm:py-24 md:px-20 md:py-26"
                      aria-label={
                        isEn
                          ? `Bottle letter chapter for ${pickedProduct.name}`
                          : `${pickedProduct.name} 的瓶中物語書頁`
                      }
                    >
                      {/* Faint horizontal rolled-paper memory shadow that gently flattens away */}
                      {!reduce ? (
                        <div
                          className="swy-paper-unroll-memory"
                          aria-hidden="true"
                        />
                      ) : null}

                      {/* Natural window-light sheen reacting softly to cursor */}
                      <div
                        className="swy-parchment-candle-glare"
                        aria-hidden="true"
                      />

                      <article className="relative z-10 mx-auto max-w-[28.5rem]">
                        {/* Classic Book Chapter Header */}
                        <header className="text-center">
                          <InkBleedBlock
                            as="p"
                            scrollRootRef={modalScrollRef}
                            initialDelayMs={140}
                            instant={revealAllInk}
                            reduce={reduce}
                            className="text-[11px] uppercase tracking-[0.28em] text-[#3A332C]"
                            style={{ fontFamily: "var(--font-serif)" }}
                          >
                            {isEn
                              ? `— CHAPTER ${activeDetails.chapterWord} —`
                              : `— CHAPTER ${activeDetails.chapterWord} · 第${activeDetails.chapterZh}章 —`}
                          </InkBleedBlock>

                          <InkBleedBlock
                            as="h3"
                            variant="title"
                            scrollRootRef={modalScrollRef}
                            initialDelayMs={260}
                            instant={revealAllInk}
                            reduce={reduce}
                            className="mt-5 text-[2.1rem] font-normal italic leading-[1.18] tracking-[0.015em] text-[#151311] text-balance sm:text-[2.65rem]"
                            style={{ fontFamily: "var(--font-serif)" }}
                          >
                            {productName(pickedProduct, locale)}
                          </InkBleedBlock>

                          {activeDetails.descriptor ? (
                            <InkBleedBlock
                              as="p"
                              scrollRootRef={modalScrollRef}
                              initialDelayMs={420}
                              instant={revealAllInk}
                              reduce={reduce}
                              className="mx-auto mt-5 max-w-[23rem] text-[0.94rem] italic leading-[1.85] text-[#4A4138] text-pretty"
                              style={{ fontFamily: "var(--font-serif)" }}
                            >
                              「{activeDetails.descriptor}」
                            </InkBleedBlock>
                          ) : null}
                        </header>

                        {/* Opening Story Section */}
                        <div
                          className="mt-12 space-y-4 text-justify text-[15.5px] leading-[2.02] tracking-[0.015em] text-[#181512] sm:mt-14 sm:text-[16px]"
                          style={{ fontFamily: "var(--font-serif)" }}
                        >
                          {activeDetails.introParagraphs.map(
                            (paragraph, idx) => (
                              <InkBleedBlock
                                key={`${pickedProduct.id}-intro-${idx}`}
                                scrollRootRef={modalScrollRef}
                                initialDelayMs={
                                  idx < 4 ? 620 + idx * 240 : undefined
                                }
                                instant={revealAllInk}
                                reduce={reduce}
                                className={`text-pretty ${
                                  idx > 0
                                    ? isEn
                                      ? "swy-book-indent-en"
                                      : "swy-book-indent-zh"
                                    : ""
                                }`}
                              >
                                {paragraph}
                              </InkBleedBlock>
                            )
                          )}
                        </div>

                        {/* Literary dinkus (* * *) */}
                        {activeDetails.introParagraphs.length > 0 &&
                        activeDetails.bodyParagraphs.length > 0 ? (
                          <InkBleedBlock
                            as="p"
                            scrollRootRef={modalScrollRef}
                            initialDelayMs={
                              activeDetails.introParagraphs.length <= 3
                                ? 620 +
                                  activeDetails.introParagraphs.length * 240
                                : undefined
                            }
                            instant={revealAllInk}
                            reduce={reduce}
                            className="my-8 select-none text-center text-[11px] tracking-[0.75em] text-[#5B5146]/70"
                          >
                            * * *
                          </InkBleedBlock>
                        ) : null}

                        {/* Complete Full Story Body */}
                        <div
                          className="space-y-4 text-justify text-[15px] leading-[2.04] tracking-[0.015em] text-[#221E1A] sm:text-[15.5px]"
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
                                      ? 620 + globalIdx * 240
                                      : undefined
                                  }
                                  instant={revealAllInk}
                                  reduce={reduce}
                                  className={
                                    isPoeticClosingLine
                                      ? "pt-2 text-left text-[#151311] text-pretty"
                                      : `text-pretty ${
                                          bIdx > 0
                                            ? isEn
                                              ? "swy-book-indent-en"
                                              : "swy-book-indent-zh"
                                            : ""
                                        }`
                                  }
                                >
                                  {paragraph}
                                </InkBleedBlock>
                              );
                            }
                          )}
                        </div>

                        {/* Book Colophon Signature with Interactive Scent Note Touches */}
                        <InkBleedBlock
                          as="div"
                          scrollRootRef={modalScrollRef}
                          instant={revealAllInk}
                          reduce={reduce}
                          className="mt-14 pt-6"
                        >
                          <div className="border-t border-[#1A1714]/12 pt-6 text-right">
                            <p
                              className="text-[12.5px] italic tracking-[0.14em] text-[#2B2520]"
                              style={{ fontFamily: "var(--font-serif)" }}
                            >
                              — SWY · {isEn ? "Tidal Archive" : "潮汐檔案"}
                            </p>

                            {activeDetails.family ||
                            activeDetails.notesList.length > 0 ? (
                              <p
                                className="mt-2.5 flex flex-wrap items-center justify-end gap-x-1.5 gap-y-1 text-[11px] leading-[1.7] tracking-[0.09em] text-[#5F554A]"
                                style={{ fontFamily: "var(--font-sans)" }}
                              >
                                {activeDetails.family ? (
                                  <span>{activeDetails.family}</span>
                                ) : null}
                                {activeDetails.family &&
                                activeDetails.notesList.length > 0 ? (
                                  <span
                                    className="opacity-45"
                                    aria-hidden="true"
                                  >
                                    —
                                  </span>
                                ) : null}
                                {activeDetails.notesList.map((note, nIdx) => (
                                  <span
                                    key={`${note}-${nIdx}`}
                                    className="inline-flex items-center gap-1.5"
                                  >
                                    <span className="swy-scent-note-chip cursor-default">
                                      {note}
                                    </span>
                                    {nIdx <
                                    activeDetails.notesList.length - 1 ? (
                                      <span
                                        className="opacity-40"
                                        aria-hidden="true"
                                      >
                                        ·
                                      </span>
                                    ) : null}
                                  </span>
                                ))}
                              </p>
                            ) : null}
                          </div>

                          <div className="mt-11 flex flex-col items-center gap-4">
                            <LocalizedLink
                              to={ROUTES.product(pickedProduct.id)}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCloseModal();
                              }}
                              className="swy-story-cta inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 border border-[#191613] bg-[#191613] px-8 py-3 text-[11px] font-medium uppercase tracking-[0.24em] text-[#F2ECE2] shadow-[0_10px_24px_rgba(25,22,19,0.24)] hover:bg-[#0D0B0A] sm:w-auto sm:min-w-[230px]"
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
                              className="inline-flex min-h-[42px] cursor-pointer items-center justify-center px-4 py-2 text-[10.5px] tracking-[0.2em] text-[#554B41] underline decoration-[#191613]/30 underline-offset-[6px] transition-[color,text-decoration-color,transform] duration-150 ease-out hover:text-[#151311] hover:decoration-[#151311] active:scale-[0.96]"
                              style={{ fontFamily: "var(--font-sans)" }}
                            >
                              {isEn
                                ? "Close this page & pick another"
                                : "合上這一頁，再拾一支"}
                            </button>
                          </div>

                          <p
                            className="mt-10 select-none text-center text-[11px] tracking-[0.22em] text-[#6E6459]/75 swy-tnum"
                            style={{ fontFamily: "var(--font-serif)" }}
                            aria-hidden="true"
                          >
                            {activeDetails.code}
                          </p>
                        </InkBleedBlock>
                      </article>
                    </div>
                  </motion.div>

                  {/* Floating subtle scroll hint at viewport bottom — disappears once reader starts scrolling */}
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
                            ? "Scroll down to read the full chapter ↓"
                            : "向下捲讀完整章節 ↓"}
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
