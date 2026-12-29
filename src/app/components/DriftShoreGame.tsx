import {
  lazy,
  Suspense,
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
import { productDescriptor, productName } from "../lib/productLocale";
import { ROUTES } from "../constants/routes";
import { useDriftShoreModal } from "../context/DriftShoreModalContext";
import { useLanguage } from "../context/LanguageContext";
import {
  EDITORIAL_EASE,
  usePrefersReducedMotion,
} from "../utils/editorialLandingMotion";
import { LocalizedLink } from "./LocalizedLink";

const LazyPaperUnfoldStage = lazy(() => import("./PaperUnfoldStage"));

type PaperFxState = {
  id: number;
  mode: "unfold" | "fold";
  seed: number;
  targetRect: { left: number; top: number; width: number; height: number } | null;
  afterFold?: "shore" | "close";
} | null;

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
 * Pure branding — zero fragrance spoilers, zero crosshairs, zero artificial rings.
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
 * Strictly sequential ink-develop block controlled exclusively by a single
 * monotonic `revealedOrder` cursor in the parent — mathematically guaranteeing
 * paragraphs ALWAYS appear in exact top-to-bottom order and never race ahead.
 */
function SequentialInkBlock({
  children,
  order,
  revealedOrder,
  registerRef,
  instant,
  reduce,
  variant = "sweep",
  className = "",
  style,
  as = "p",
}: {
  children: ReactNode;
  order: number;
  revealedOrder: number;
  registerRef: (order: number, el: HTMLElement | null) => void;
  instant: boolean;
  reduce: boolean;
  variant?: "sweep" | "title";
  className?: string;
  style?: CSSProperties;
  as?: "p" | "div" | "h3";
}) {
  const isInked = instant || reduce || order <= revealedOrder;
  const variantClass =
    variant === "title" ? "swy-ink-bleed-item--title" : "";
  const inkStateClass =
    reduce || instant
      ? `swy-ink-bleed-item ${variantClass} is-ink-instant`
      : isInked
        ? `swy-ink-bleed-item ${variantClass} is-inked`
        : `swy-ink-bleed-item ${variantClass}`;

  const setRef = useCallback(
    (node: HTMLElement | null) => {
      registerRef(order, node);
    },
    [order, registerRef]
  );

  if (as === "div") {
    return (
      <div
        ref={setRef}
        data-ink-order={order}
        className={`${inkStateClass} ${className}`}
        style={style}
      >
        {children}
      </div>
    );
  }

  if (as === "h3") {
    return (
      <h3
        ref={setRef}
        data-ink-order={order}
        className={`${inkStateClass} ${className}`}
        style={style}
      >
        {children}
      </h3>
    );
  }

  return (
    <p
      ref={setRef}
      data-ink-order={order}
      className={`${inkStateClass} ${className}`}
      style={style}
    >
      {children}
    </p>
  );
}

/**
 * Seamless 35mm Darkroom Cinema Flow (zero boxy jump cuts):
 *   shore       -> calm 35mm monochrome shoreline, pure moonlight focus on hovered bottle
 *   approach    -> modal chrome & border dissolve away while camera slowly dollies into the bottle
 *   prelude     -> borderless pure-darkroom interlude title card breathes gently
 *   preludeFade -> title card softly dissolves out right into the developing paper
 *   unfurl      -> organically-shaped 160gsm cotton paper leaf develops & reveals text strictly in order
 */
type ShorePhase = "shore" | "approach" | "prelude" | "preludeFade" | "unfurl";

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
  const blockElsRef = useRef<(HTMLElement | null)[]>([]);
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
  const [shorePanProgress, setShorePanProgress] = useState(0.5);
  const [paperFx, setPaperFx] = useState<PaperFxState>(null);
  const [leafHandedOver, setLeafHandedOver] = useState(true);
  const paperFxSeqRef = useRef(0);

  // Monotonic strictly-ordered ink reveal state: revealedOrder advances +1 strictly up to maxVisibleOrder
  const [revealedOrder, setRevealedOrder] = useState(-1);
  const [maxVisibleOrder, setMaxVisibleOrder] = useState(-1);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const registerBlockRef = useCallback(
    (order: number, el: HTMLElement | null) => {
      blockElsRef.current[order] = el;
    },
    []
  );

  // Preload 35mm shoreline & 160gsm cotton book paper texture
  useEffect(() => {
    const assets = [
      "/shore/drift-shore-35mm.webp",
      "/shore/book-paper-texture.webp",
    ];
    assets.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
    return clearAllTimers;
  }, [clearAllTimers]);

  const resetShoreHover = useCallback(() => {
    shoreStageRef.current?.classList.remove("is-hover");
  }, []);

  // Calm silver moonlight following cursor across the grounded shoreline photograph
  const handleShorePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (reduce || phase !== "shore" || e.pointerType === "touch") return;
      const stage = shoreStageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      stage.classList.add("is-hover");
      stage.style.setProperty("--shore-gx", `${(px * 100).toFixed(1)}%`);
      stage.style.setProperty("--shore-gy", `${(py * 100).toFixed(1)}%`);
    },
    [reduce, phase]
  );

  // Subtle natural window sheen following cursor across the 160gsm cotton book leaf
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

  const handleCloseModalImmediate = useCallback(() => {
    clearAllTimers();
    resetShoreHover();
    setPaperFx(null);
    setIsClosingLeaf(false);
    setLeafHandedOver(true);
    closeShoreModal();
  }, [clearAllTimers, resetShoreHover, closeShoreModal]);

  const startFoldTransition = useCallback(
    (afterFold: "shore" | "close") => {
      clearAllTimers();
      resetShoreHover();

      if (phase !== "unfurl" || reduce) {
        if (afterFold === "close") {
          handleCloseModalImmediate();
        } else {
          setPaperFx(null);
          setIsClosingLeaf(false);
          setLeafHandedOver(true);
          setPhase("shore");
          setHoveredIdx(null);
          setRevealAllInk(false);
          setShowScrollCue(true);
          if (modalScrollRef.current) modalScrollRef.current.scrollTop = 0;
        }
        return;
      }

      // Already folding -> ignore duplicate clicks
      if (paperFx?.mode === "fold") return;

      const rect = parchmentFrameRef.current?.getBoundingClientRect();
      const targetRect =
        rect && rect.width > 120
          ? {
              left: rect.left,
              top: rect.top,
              width: rect.width,
              height: rect.height,
            }
          : null;

      paperFxSeqRef.current += 1;
      setPaperFx({
        id: paperFxSeqRef.current,
        mode: "fold",
        seed: 7 + (pickedSpotIdx ?? 0) * 13,
        targetRect,
        afterFold,
      });
    },
    [
      clearAllTimers,
      resetShoreHover,
      phase,
      reduce,
      paperFx,
      pickedSpotIdx,
      handleCloseModalImmediate,
    ]
  );

  const handleCloseModal = useCallback(() => {
    if (phase === "unfurl" && !reduce) {
      startFoldTransition("close");
      return;
    }
    handleCloseModalImmediate();
  }, [phase, reduce, startFoldTransition, handleCloseModalImmediate]);

  // Reset cleanly whenever modal closes
  useEffect(() => {
    if (!isOpen) {
      clearAllTimers();
      resetShoreHover();
      setPhase("shore");
      setHoveredIdx(null);
      setRevealAllInk(false);
      setShowScrollCue(true);
      setIsClosingLeaf(false);
      setPaperFx(null);
      setLeafHandedOver(true);
      setRevealedOrder(-1);
      setMaxVisibleOrder(-1);
      blockElsRef.current = [];
    }
  }, [isOpen, clearAllTimers, resetShoreHover]);

  // Quietly pre-load the lazy Three.js paper physics chunk & warm the solver cache while user browses the shore
  useEffect(() => {
    if (!isOpen || reduce) return;
    const t = window.setTimeout(() => {
      import("./PaperUnfoldStage")
        .then((mod) => mod.prewarmPaperUnfold())
        .catch(() => {
          // Graceful fallback if chunk preload fails
        });
    }, 360);
    return () => window.clearTimeout(t);
  }, [isOpen, reduce]);

  // Center the mobile panoramic shoreline whenever returning to the shore stage
  useEffect(() => {
    if (!isOpen || phase !== "shore") return;
    const raf = window.requestAnimationFrame(() => {
      const pan = shorePanRef.current;
      if (!pan) return;
      const maxScroll = pan.scrollWidth - pan.clientWidth;
      if (maxScroll > 4) {
        pan.scrollLeft = Math.round(maxScroll * 0.48);
        setShorePanProgress(0.48);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen, phase]);

  const handleShorePanScroll = useCallback(() => {
    const pan = shorePanRef.current;
    if (!pan) return;
    const maxScroll = pan.scrollWidth - pan.clientWidth;
    if (maxScroll <= 0) return;
    setShorePanProgress(Math.min(1, Math.max(0, pan.scrollLeft / maxScroll)));
  }, []);

  // Lock body scroll, manage focus entry & restoration, and bind Escape while modal is open
  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const prevOverflow = document.body.style.overflow;
    const prevOverscroll = document.documentElement.style.overscrollBehavior;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overscrollBehavior = "none";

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
      document.documentElement.style.overscrollBehavior = prevOverscroll;
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus?.({ preventScroll: true });
    };
  }, [isOpen, handleCloseModal]);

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

    const introRaw = isEn
      ? PDP_STORY_INTRO_EN[pickedProduct.id] || pickedProduct.shortStory.en
      : PDP_STORY_INTRO_ZH[pickedProduct.id] || pickedProduct.shortStory.zh;
    const bodyRaw = isEn
      ? PDP_STORY_BODY_EN[pickedProduct.id] || pickedProduct.longStory?.en || ""
      : PDP_STORY_BODY_ZH[pickedProduct.id] || pickedProduct.longStory?.zh || "";

    const introParagraphs = splitStoryParagraphs(introRaw);
    const bodyParagraphs = splitStoryParagraphs(bodyRaw);

    // Pre-assign strict sequential integer orders to every visual block on the leaf
    let cursor = 0;
    const chapterOrder = cursor++;
    const titleOrder = cursor++;
    const descriptorOrder = descriptor ? cursor++ : -1;
    const introOrders = introParagraphs.map(() => cursor++);
    const dinkusOrder =
      introParagraphs.length > 0 && bodyParagraphs.length > 0 ? cursor++ : -1;
    const bodyOrders = bodyParagraphs.map(() => cursor++);
    const colophonOrder = cursor++;
    const totalOrderedBlocks = cursor;

    return {
      code: SHORE_HOTSPOTS[pickedSpotIdx]?.code ?? "01",
      chapterWord: CHAPTER_WORDS[pickedSpotIdx] ?? "ONE",
      chapterZh: CHAPTER_ZH[pickedSpotIdx] ?? "一",
      descriptor,
      introParagraphs,
      bodyParagraphs,
      chapterOrder,
      titleOrder,
      descriptorOrder,
      introOrders,
      dinkusOrder,
      bodyOrders,
      colophonOrder,
      totalOrderedBlocks,
    };
  }, [pickedProduct, pickedSpotIdx, locale, isEn]);

  // Scan which ordered blocks have entered the modal viewport (monotonic maxVisibleOrder)
  useEffect(() => {
    const scroller = modalScrollRef.current;
    if (!scroller) return;

    scroller.scrollTop = 0;
    if (phase !== "unfurl" || !activeDetails || !leafHandedOver) {
      setRevealedOrder(-1);
      setMaxVisibleOrder(-1);
      return;
    }

    if (reduce) {
      setMaxVisibleOrder(activeDetails.totalOrderedBlocks - 1);
      setRevealedOrder(activeDetails.totalOrderedBlocks - 1);
      return;
    }

    setRevealedOrder(-1);
    setMaxVisibleOrder(-1);

    let rafId = 0;
    const scanVisibleOrder = () => {
      const rootBottom = scroller.getBoundingClientRect().bottom;
      let highestVisible = -1;
      for (let i = 0; i < activeDetails.totalOrderedBlocks; i++) {
        const el = blockElsRef.current[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= rootBottom - 20) {
          highestVisible = i;
        } else {
          break;
        }
      }
      if (highestVisible >= 0) {
        setMaxVisibleOrder((prev) => Math.max(prev, highestVisible));
      }

      const remaining =
        scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
      setShowScrollCue(remaining > 140 && scroller.scrollTop < 120);
    };

    const onScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(scanVisibleOrder);
    };

    const initialTimer = window.setTimeout(scanVisibleOrder, 180);
    const settledTimer = window.setTimeout(scanVisibleOrder, 1200);
    scroller.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(initialTimer);
      window.clearTimeout(settledTimer);
      scroller.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [phase, pickedSpotIdx, locale, reduce, activeDetails, leafHandedOver]);

  // Single monotonic sequential scheduler: advances revealedOrder strictly +1 at a time
  useEffect(() => {
    if (phase !== "unfurl" || !leafHandedOver || reduce || revealAllInk) return;
    if (revealedOrder >= maxVisibleOrder) return;

    const backlog = maxVisibleOrder - revealedOrder;
    let waitMs: number;
    if (revealedOrder === -1) {
      // Short breath right as the flattened 3D paper hands over to the real 160gsm leaf
      waitMs = 220;
    } else if (revealedOrder <= 2 && backlog <= 3) {
      // Deliberate poetic cadence for Chapter -> Italic Title -> Epigraph when reading from top
      waitMs = 520;
    } else if (backlog >= 8) {
      // Crisp top-to-bottom waterfall catch-up when a mobile reader flick-scrolls fast (still 100% strictly ordered)
      waitMs = 45;
    } else if (backlog >= 4) {
      waitMs = 90;
    } else if (backlog >= 2) {
      waitMs = 190;
    } else {
      // Unhurried literary reading cadence paragraph-by-paragraph
      waitMs = 460;
    }

    const timer = window.setTimeout(() => {
      setRevealedOrder((prev) => prev + 1);
    }, waitMs);

    return () => window.clearTimeout(timer);
  }, [phase, leafHandedOver, revealedOrder, maxVisibleOrder, reduce, revealAllInk]);

  const enterUnfurlWithPaperFx = useCallback(
    (spotIdx: number) => {
      setIsClosingLeaf(false);
      setPhase("unfurl");
      if (reduce) {
        setLeafHandedOver(true);
        setPaperFx(null);
        return;
      }
      setLeafHandedOver(false);
      if (modalScrollRef.current) modalScrollRef.current.scrollTop = 0;

      // Measure the exact mounted HTML .swy-book-leaf rect on the next paint so the 3D paper lands pixel-perfect
      const rafId = window.requestAnimationFrame(() => {
        const rect = parchmentFrameRef.current?.getBoundingClientRect();
        const targetRect =
          rect && rect.width > 120
            ? {
                left: rect.left,
                top: rect.top,
                width: rect.width,
                height: rect.height,
              }
            : null;
        paperFxSeqRef.current += 1;
        setPaperFx({
          id: paperFxSeqRef.current,
          mode: "unfold",
          seed: 7 + spotIdx * 13,
          targetRect,
        });
      });
      timersRef.current.push(
        window.setTimeout(() => window.cancelAnimationFrame(rafId), 2000)
      );
    },
    [reduce]
  );

  // 3D physical fold-up back to the black-sand shore
  const handleBackToShore = useCallback(() => {
    startFoldTransition("shore");
  }, [startFoldTransition]);

  const skipToUnfurl = useCallback(() => {
    clearAllTimers();
    enterUnfurlWithPaperFx(pickedSpotIdx ?? 0);
  }, [clearAllTimers, enterUnfurlWithPaperFx, pickedSpotIdx]);

  const handlePaperFxHandover = useCallback(() => {
    setPaperFx((current) => {
      if (!current) return current;
      if (current.mode === "unfold") {
        setLeafHandedOver(true);
      } else {
        setIsClosingLeaf(true);
      }
      return current;
    });
  }, []);

  const handlePaperFxComplete = useCallback(() => {
    setPaperFx((current) => {
      if (!current) return null;
      if (current.mode === "unfold") {
        setLeafHandedOver(true);
      } else {
        setIsClosingLeaf(false);
        setLeafHandedOver(true);
        if (current.afterFold === "close") {
          window.setTimeout(() => closeShoreModal(), 0);
        } else {
          setPhase("shore");
          setHoveredIdx(null);
          setRevealAllInk(false);
          setShowScrollCue(true);
          if (modalScrollRef.current) modalScrollRef.current.scrollTop = 0;
        }
      }
      return null;
    });
  }, [closeShoreModal]);

  const handlePickBottle = useCallback(
    (spotIdx: number) => {
      if (phase !== "shore") return;
      clearAllTimers();
      resetShoreHover();
      blockElsRef.current = [];
      setPickedSpotIdx(spotIdx);
      setHoveredIdx(spotIdx);
      setRevealAllInk(false);
      setShowScrollCue(true);
      setIsClosingLeaf(false);
      setPaperFx(null);
      setRevealedOrder(-1);
      setMaxVisibleOrder(-1);
      setDiscoveredSpots((prev) =>
        prev.includes(spotIdx) ? prev : [...prev, spotIdx]
      );

      if (reduce) {
        setLeafHandedOver(true);
        setPhase("unfurl");
        return;
      }

      // Seamless 35mm darkroom dissolve -> 3D physical cotton paper unfold:
      // 0ms: border & header dissolve away + slow dolly-in onto the real bottle on wet sand
      // 860ms: pure borderless darkroom title card softly fades in
      // 2060ms: title card softly fades out into pure black
      // 2520ms: 3D crumpled 160gsm cotton paper unfolds physically & hands over to real leaf
      setPhase("approach");

      const t1 = window.setTimeout(() => {
        setPhase("prelude");
      }, 860);

      const t2 = window.setTimeout(() => {
        setPhase("preludeFade");
      }, 2060);

      const t3 = window.setTimeout(() => {
        enterUnfurlWithPaperFx(spotIdx);
      }, 2520);

      timersRef.current = [t1, t2, t3];
    },
    [phase, clearAllTimers, resetShoreHover, reduce, enterUnfurlWithPaperFx]
  );

  const handleNewTide = useCallback(() => {
    clearAllTimers();
    resetShoreHover();
    setPhase("shore");
    setHoveredIdx(null);
    setPickedSpotIdx(null);
    setDiscoveredSpots([]);
    setRevealAllInk(false);
    setIsClosingLeaf(false);
    setTideMapping((prev) => shuffleProducts(prev));
  }, [clearAllTimers, resetShoreHover]);

  const handlePickRandomBottle = useCallback(() => {
    if (phase !== "shore") return;
    const undiscovered = SHORE_HOTSPOTS.map((_, idx) => idx).filter(
      (idx) => !discoveredSpots.includes(idx)
    );
    const pool =
      undiscovered.length > 0
        ? undiscovered
        : SHORE_HOTSPOTS.map((_, idx) => idx);
    const chosen = pool[Math.floor(Math.random() * pool.length)] ?? 0;
    handlePickBottle(chosen);
  }, [phase, discoveredSpots, handlePickBottle]);

  const isTransitioning =
    phase === "approach" || phase === "prelude" || phase === "preludeFade";
  const isUnfurled =
    phase === "unfurl" && Boolean(pickedProduct && activeDetails);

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
            duration: reduce ? 0 : 0.45,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="swy-keep-dark swy-modal-scroller fixed inset-0 z-[115] overflow-y-auto bg-[#050609]/95 backdrop-blur-[12px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) handleCloseModal();
          }}
        >
          {/* Hidden SVG clip paths giving the 160gsm cotton paper a subtle, organic, non-rectangular handmade sheet shape */}
          <svg
            aria-hidden="true"
            width="0"
            height="0"
            className="pointer-events-none fixed opacity-0"
          >
            <defs>
              <clipPath id="swy-paper-shape-main" clipPathUnits="objectBoundingBox">
                <path d="M 0.014,0.004 C 0.24,0.0004 0.48,0.0052 0.72,0.0018 C 0.86,0.0002 0.94,0.0046 0.985,0.0022 C 0.992,0.16 0.984,0.34 0.994,0.54 C 0.999,0.72 0.986,0.88 0.980,0.993 C 0.82,0.9994 0.62,0.9948 0.38,0.9988 C 0.20,0.9998 0.08,0.9956 0.017,0.9978 C 0.006,0.84 0.015,0.66 0.007,0.46 C 0.002,0.28 0.016,0.12 0.014,0.004 Z" />
              </clipPath>
              <clipPath id="swy-paper-shape-under" clipPathUnits="objectBoundingBox">
                <path d="M 0.012,0.005 C 0.30,0.0012 0.64,0.006 0.988,0.003 C 0.994,0.28 0.985,0.64 0.986,0.996 C 0.70,0.999 0.34,0.994 0.014,0.997 C 0.007,0.72 0.016,0.34 0.012,0.005 Z" />
              </clipPath>
            </defs>
          </svg>

          {/* Quiet darkroom ambient glow */}
          <motion.div
            className="pointer-events-none fixed inset-0"
            aria-hidden="true"
            animate={{
              opacity: isUnfurled ? 1 : isTransitioning ? 0.35 : 0.25,
            }}
            transition={{ duration: 1.0, ease: [0.22, 1, 0.36, 1] }}
            style={{
              background: isUnfurled
                ? "radial-gradient(ellipse 64% 66% at 48% 36%, rgba(232, 224, 210, 0.095) 0%, rgba(140, 128, 112, 0.025) 48%, transparent 76%)"
                : "radial-gradient(ellipse 56% 52% at 50% 48%, rgba(248, 248, 249, 0.045) 0%, transparent 70%)",
            }}
          />

          {/* Full-scroll centering stage */}
          <div
            className={`relative z-10 flex min-h-full w-full justify-center ${
              isUnfurled
                ? "items-start px-2.5 pb-20 pt-2.5 sm:px-6 sm:pb-28 sm:pt-5 md:px-8"
                : "items-center px-0 py-4 sm:px-6 sm:py-8 md:px-8"
            }`}
            style={{
              paddingTop: isUnfurled
                ? "max(0.625rem, env(safe-area-inset-top, 0px))"
                : "max(1rem, env(safe-area-inset-top, 0px))",
              paddingBottom: isUnfurled
                ? "max(5.5rem, env(safe-area-inset-bottom, 0px))"
                : "max(1.25rem, env(safe-area-inset-bottom, 0px))",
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
                  : { opacity: 0, y: 14, scale: 0.975, filter: "blur(3px)" }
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
                        duration: 0.18,
                        ease: [0.22, 1, 0.36, 1],
                      },
                    }
              }
              transition={{
                duration: reduce ? 0 : 0.48,
                ease: [0.22, 1, 0.36, 1],
              }}
              className={`relative flex w-full flex-col outline-none ${
                isUnfurled ? "max-w-[700px]" : "max-w-[1060px]"
              }`}
              onMouseDown={(e) => e.stopPropagation()}
            >
              {/* Quiet modal top bar — gracefully dissolves out during darkroom cut and 3D paper unfold/fold */}
              <motion.div
                animate={{
                  opacity:
                    isTransitioning ||
                    (isUnfurled && (!leafHandedOver || isClosingLeaf || paperFx?.mode === "fold"))
                      ? 0
                      : 1,
                }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className={
                  isUnfurled
                    ? `sticky top-0 z-30 -mx-2 mb-3 flex items-center justify-between gap-3 bg-gradient-to-b from-[#050609]/92 via-[#050609]/76 to-transparent px-2 pb-2.5 pt-1.5 backdrop-blur-[2px] sm:mb-5 sm:gap-4 sm:pb-4 sm:pt-2 ${
                        !leafHandedOver || isClosingLeaf || paperFx?.mode === "fold"
                          ? "pointer-events-none"
                          : ""
                      }`
                    : `mb-4 flex items-start justify-between gap-3 px-5 sm:mb-4 sm:gap-4 sm:px-0 ${
                        isTransitioning ? "pointer-events-none" : ""
                      }`
                }
              >
                {!isUnfurled ? (
                  <div className="min-w-0">
                    <p
                      className="text-[10px] uppercase tracking-[0.3em] text-[#F2F0ED]/45"
                      style={{ fontFamily: "var(--font-sans)" }}
                    >
                      {isEn ? "The Shore" : "潮退之後"}
                    </p>
                    <h2
                      id="drift-shore-heading"
                      className="mt-1.5 text-[1.28rem] font-normal leading-[1.3] tracking-[0.02em] text-[#F2F0ED] text-balance sm:text-[1.55rem]"
                      style={{ fontFamily: "var(--font-sans)" }}
                    >
                      {isEn
                        ? "Pick up one bottle from the shore."
                        : "在岸邊，拾起一支漂流瓶。"}
                    </h2>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 sm:gap-4">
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
                      className="swy-tap-clean inline-flex min-h-[44px] cursor-pointer items-center gap-2 pr-2 text-[10.5px] uppercase tracking-[0.22em] text-[#F2F0ED]/78 transition-[color,transform] duration-150 ease-out hover:text-[#F2F0ED] active:scale-[0.96] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-white/70"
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
                  className={`swy-tap-clean inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-[#F2F0ED]/78 transition-[background-color,border-color,color,transform] duration-150 ease-out hover:text-[#F2F0ED] active:scale-[0.95] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white/80 sm:border sm:border-white/15 sm:bg-[#0A0C11]/75 sm:px-3 sm:backdrop-blur-sm sm:hover:border-white/35 sm:hover:bg-white/[0.12] ${
                    isUnfurled
                      ? "border border-white/12 bg-[#0A0C11]/65 px-2.5 backdrop-blur-sm"
                      : "-mr-2 border-0 bg-transparent px-2"
                  }`}
                  style={{ fontFamily: "var(--font-sans)" }}
                >
                  <span className="hidden sm:inline">
                    {isEn ? "Close" : "關閉"}
                  </span>
                  <X size={17} strokeWidth={1.45} aria-hidden="true" />
                </button>
              </motion.div>

              {/* ================================================================
                  Stage 1: Calm 35mm Monochrome Shoreline -> Borderless Darkroom Cut
                  Mobile: Full-bleed panoramic shoreline (pan & tap real bottles directly, zero boxy buttons)
                  Desktop: Framed 16:9 darkroom photograph
                 ================================================================ */}
              {!isUnfurled ? (
                <div className="flex flex-col">
                  <div
                    ref={shoreStageRef}
                    onPointerMove={handleShorePointerMove}
                    onPointerLeave={resetShoreHover}
                    className={`swy-shore-stage transition-[border-color,background-color,box-shadow] duration-700 ${
                      isTransitioning
                        ? "border-0 bg-transparent p-0 shadow-none sm:border sm:border-transparent sm:p-2.5"
                        : "border-0 bg-transparent p-0 shadow-none sm:border sm:border-white/14 sm:bg-white/[0.03] sm:p-2.5 sm:shadow-[0_38px_100px_rgba(0,0,0,0.82)]"
                    }`}
                  >
                    <div className="relative w-full overflow-hidden bg-transparent sm:aspect-[16/9]">
                      {/* Horizontal pan scroller on mobile (<640px) so the 35mm shoreline fills the screen and every bottle is large & effortless to tap */}
                      <div
                        ref={shorePanRef}
                        onScroll={handleShorePanScroll}
                        className="swy-no-scrollbar relative h-[54svh] min-h-[340px] max-h-[450px] w-full overflow-x-auto overflow-y-hidden touch-pan-x sm:h-full sm:min-h-0 sm:max-h-none sm:overflow-hidden"
                        style={{ WebkitOverflowScrolling: "touch" }}
                      >
                        {/* Real 35mm Black-Sand Shoreline Photograph — slow cinema dolly dissolve into darkroom */}
                        <motion.div
                          className="relative aspect-[16/9] h-full shrink-0 will-change-transform sm:w-full"
                          style={{
                            transformOrigin: activeSpot
                              ? `${activeSpot.x}% ${activeSpot.y}%`
                              : "50% 50%",
                          }}
                          animate={
                            phase === "approach" && !reduce
                              ? {
                                  scale: 1.32,
                                  opacity: 0.36,
                                  filter: "blur(3px) brightness(0.55)",
                                }
                              : (phase === "prelude" ||
                                    phase === "preludeFade") &&
                                  !reduce
                                ? {
                                    scale: 1.44,
                                    opacity: 0,
                                    filter: "blur(8px) brightness(0.2)",
                                  }
                                : {
                                    scale: 1,
                                    opacity: 1,
                                    filter: "blur(0px) brightness(1)",
                                  }
                          }
                          transition={{
                            duration: phase === "approach" ? 0.92 : 0.78,
                            ease: EDITORIAL_EASE,
                          }}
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

                          <div
                            className="swy-shore-sheen pointer-events-none absolute inset-0"
                            aria-hidden="true"
                          />

                          <div className="swy-shore-glare" aria-hidden="true" />

                          {/* Pure Darkroom Moonlight Spotlight focusing onto the hovered bottle */}
                          <div
                            className="pointer-events-none absolute inset-0 transition-opacity duration-700"
                            style={{
                              opacity:
                                !isTransitioning && hoveredIdx !== null
                                  ? 1
                                  : 0.35,
                              background:
                                !isTransitioning &&
                                hoveredIdx !== null &&
                                SHORE_HOTSPOTS[hoveredIdx]
                                  ? `radial-gradient(ellipse 148px 108px at ${SHORE_HOTSPOTS[hoveredIdx].x}% ${SHORE_HOTSPOTS[hoveredIdx].y}%, rgba(248, 248, 249, 0.18) 0%, rgba(248, 248, 249, 0.04) 36%, rgba(5, 6, 9, 0.68) 100%)`
                                  : "radial-gradient(ellipse 92% 88% at 50% 55%, transparent 56%, rgba(5, 6, 9, 0.44) 100%)",
                            }}
                            aria-hidden="true"
                          />

                          {/* 8 Pure Branding Hitboxes directly on the glass bottles */}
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
                                    className="swy-tap-clean group absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer bg-transparent p-0 focus-visible:outline-1 focus-visible:outline-white/70"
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
                                      className={`pointer-events-none absolute left-1/2 hidden -translate-x-1/2 flex-col items-center gap-1.5 whitespace-nowrap px-2.5 py-1 transition-[opacity,transform] duration-400 ease-out sm:flex swy-tnum ${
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
                                        {spot.code} —{" "}
                                        {isDiscovered
                                          ? isEn
                                            ? "Reopen"
                                            : "重讀此頁"
                                          : isEn
                                            ? "Pick up"
                                            : "拾起此瓶"}
                                      </span>
                                      <span
                                        className={`h-px bg-[#F8F8F9]/55 transition-[width,opacity] duration-450 ease-out ${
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

                      {/* Soft darkroom edge feathering on mobile so the monochrome shoreline melts seamlessly into night */}
                      {!isTransitioning ? (
                        <>
                          <div
                            className="pointer-events-none absolute inset-x-0 top-0 z-20 h-14 bg-gradient-to-b from-[#050609] via-[#050609]/35 to-transparent sm:hidden"
                            aria-hidden="true"
                          />
                          <div
                            className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-14 bg-gradient-to-t from-[#050609] via-[#050609]/35 to-transparent sm:hidden"
                            aria-hidden="true"
                          />
                          <div
                            className="pointer-events-none absolute inset-y-0 left-0 z-20 w-8 bg-gradient-to-r from-[#050609]/75 to-transparent sm:hidden"
                            aria-hidden="true"
                          />
                          <div
                            className="pointer-events-none absolute inset-y-0 right-0 z-20 w-8 bg-gradient-to-l from-[#050609]/75 to-transparent sm:hidden"
                            aria-hidden="true"
                          />
                        </>
                      ) : null}

                      {/* Seamless Borderless Darkroom Cinema Interlude — always centered in viewport regardless of horizontal pan */}
                      {isTransitioning ? (
                        <div
                          onClick={skipToUnfurl}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ")
                              skipToUnfurl();
                          }}
                          aria-label={isEn ? "Open chapter now" : "立即展讀書頁"}
                          className="absolute inset-0 z-30 flex cursor-pointer flex-col items-center justify-center px-6 text-center"
                        >
                          {activeDetails ? (
                            <motion.div
                              initial={{
                                opacity: 0,
                                y: 8,
                                filter: "blur(3px)",
                              }}
                              animate={
                                phase === "prelude"
                                  ? {
                                      opacity: 1,
                                      y: 0,
                                      filter: "blur(0px)",
                                    }
                                  : phase === "preludeFade"
                                    ? {
                                        opacity: 0,
                                        y: -6,
                                        filter: "blur(3px)",
                                      }
                                    : {
                                        opacity: 0,
                                        y: 8,
                                        filter: "blur(3px)",
                                      }
                              }
                              transition={{
                                duration: phase === "preludeFade" ? 0.48 : 0.72,
                                ease: [0.22, 1, 0.36, 1],
                              }}
                              className="flex flex-col items-center"
                            >
                              <p
                                className="text-[10.5px] uppercase tracking-[0.34em] text-[#ECE4D6]/62"
                                style={{ fontFamily: "var(--font-serif)" }}
                              >
                                {isEn
                                  ? `— CHAPTER ${activeDetails.chapterWord} —`
                                  : `— CHAPTER ${activeDetails.chapterWord} · 第${activeDetails.chapterZh}章 —`}
                              </p>
                              <p
                                className="mt-3.5 max-w-[19rem] text-[1rem] font-normal italic leading-[1.7] tracking-[0.05em] text-[#F2EFE9]/90 text-balance sm:mt-4 sm:max-w-none sm:text-[1.22rem]"
                                style={{ fontFamily: "var(--font-serif)" }}
                              >
                                {isEn ? (
                                  "Unsealing a memory left along the tide."
                                ) : (
                                  <>
                                    你拾起了潮線邊，
                                    <br className="sm:hidden" />
                                    一頁尚未寄出的記憶。
                                  </>
                                )}
                              </p>
                            </motion.div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* Quiet mobile editorial caption + hairline tide scroll track (zero boxy buttons) */}
                  <motion.div
                    animate={{ opacity: isTransitioning ? 0 : 1 }}
                    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                    className={`mt-4 flex flex-col items-center gap-3 px-6 text-center sm:hidden ${
                      isTransitioning ? "pointer-events-none" : ""
                    }`}
                    style={{ fontFamily: "var(--font-sans)" }}
                  >
                    {/* 35mm darkroom hairline pan indicator */}
                    <div
                      className="relative h-px w-24 overflow-hidden bg-white/15"
                      aria-hidden="true"
                    >
                      <span
                        className="absolute left-0 top-0 h-full w-8 bg-[#F2F0ED]/72 transition-transform duration-100 ease-out"
                        style={{
                          transform: `translate3d(${(shorePanProgress * 64).toFixed(1)}px, 0, 0)`,
                        }}
                      />
                    </div>

                    <p className="text-[11px] tracking-[0.16em] text-[#F2F0ED]/48">
                      {isEn
                        ? "Swipe along the shore and tap any bottle"
                        : "左右輕滑海岸，輕觸任一支漂流瓶"}
                    </p>

                    <div className="flex items-center justify-center gap-5 swy-tnum">
                      <button
                        type="button"
                        onClick={handlePickRandomBottle}
                        className="swy-tap-clean inline-flex min-h-[44px] cursor-pointer items-center px-1 text-[11.5px] font-normal tracking-[0.22em] text-[#F2F0ED]/84 transition-[color,opacity,transform] duration-150 ease-out active:scale-[0.96] active:opacity-70 focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-white/70"
                      >
                        <span className="border-b border-white/28 pb-0.5">
                          {isEn ? "Let the tide choose" : "隨潮汐拾起"}
                        </span>
                      </button>

                      <span
                        className="select-none text-[11px] text-[#F2F0ED]/28"
                        aria-hidden="true"
                      >
                        ·
                      </span>

                      <button
                        type="button"
                        onClick={handleNewTide}
                        className="swy-tap-clean inline-flex min-h-[44px] cursor-pointer items-center px-1 text-[11.5px] font-normal tracking-[0.22em] text-[#F2F0ED]/56 transition-[color,transform] duration-150 ease-out active:scale-[0.96] active:text-[#F2F0ED] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-white/70"
                      >
                        {isEn ? "New tide" : "重新漲潮"}
                      </button>

                      {discoveredSpots.length > 0 ? (
                        <>
                          <span
                            className="select-none text-[11px] text-[#F2F0ED]/28"
                            aria-hidden="true"
                          >
                            ·
                          </span>
                          <span className="text-[10.5px] tracking-[0.18em] text-[#F2F0ED]/44">
                            {discoveredSpots.length} / {SHORE_HOTSPOTS.length}
                          </span>
                        </>
                      ) : null}
                    </div>
                  </motion.div>

                  {/* Quiet desktop shoreline footer — dissolves cleanly away during cinema cut */}
                  <motion.div
                    animate={{ opacity: isTransitioning ? 0 : 1 }}
                    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                    className={`mt-3.5 hidden items-center justify-between gap-2 text-[11px] tracking-[0.14em] text-[#F2F0ED]/52 sm:flex swy-tnum ${
                      isTransitioning ? "pointer-events-none" : ""
                    }`}
                    style={{ fontFamily: "var(--font-sans)" }}
                  >
                    <p>
                      {isEn
                        ? "Eight bottles rest along the wet black sand. Select any bottle to open its story."
                        : "八支玻璃瓶落在潮線與黑砂之間，輕點任一支即可拾起展讀。"}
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
                        className="swy-tap-clean cursor-pointer border-b border-transparent pb-0.5 uppercase tracking-[0.2em] text-[#F2F0ED]/72 transition-[color,border-color,transform] duration-150 ease-out hover:border-[#F2F0ED]/60 hover:text-[#F2F0ED] active:scale-[0.96] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-white/70"
                      >
                        {isEn ? "New tide" : "重新漲潮"}
                      </button>
                    </div>
                  </motion.div>
                </div>
              ) : pickedProduct && activeDetails ? (
                /* ==============================================================
                   Stage 2: Organically-Shaped 160gsm Handmade Cotton Book Leaf
                   Non-rectangular natural paper contour + strictly sequential ink reveal
                   ============================================================== */
                <div className="swy-parchment-stage mx-auto w-full max-w-[668px]">
                  <motion.div
                    key={`leaf-${pickedProduct.id}-${pickedSpotIdx}`}
                    initial={reduce ? { opacity: 1 } : { opacity: 0 }}
                    animate={
                      isClosingLeaf
                        ? {
                            opacity: 0,
                            transition: { duration: 0.08 },
                          }
                        : leafHandedOver
                          ? {
                              opacity: 1,
                              transition: { duration: 0.06 },
                            }
                          : {
                              opacity: 0,
                              transition: { duration: 0 },
                            }
                    }
                    className="swy-book-leaf-wrap relative flex w-full flex-col"
                  >
                    {/* Subtle underlying cotton sheet tilted 0.55deg for physical stacked paper shape */}
                    <div
                      className="swy-book-leaf-underlay"
                      aria-hidden="true"
                    />

                    <div
                      ref={parchmentFrameRef}
                      onPointerMove={handleParchmentPointerMove}
                      onPointerLeave={handleParchmentPointerLeave}
                      onClick={() => {
                        if (!revealAllInk) setRevealAllInk(true);
                      }}
                      className="swy-parchment-frame swy-book-leaf relative z-10 overflow-hidden px-6 py-12 sm:px-18 sm:py-24 md:px-22 md:py-26"
                      aria-label={
                        isEn
                          ? `Bottle letter chapter for ${pickedProduct.name}`
                          : `${pickedProduct.name} 的瓶中物語書頁`
                      }
                    >
                      {/* Natural window light & subtly curled paper-corner highlight */}
                      <div
                        className="swy-book-window-light"
                        aria-hidden="true"
                      />
                      <div
                        className="swy-book-curl-highlight"
                        aria-hidden="true"
                      />
                      <div
                        className="swy-parchment-candle-glare"
                        aria-hidden="true"
                      />

                      <article
                        className={`relative z-10 mx-auto max-w-[28.5rem] transition-opacity duration-150 ${
                          paperFx?.mode === "fold" ? "opacity-0" : "opacity-100"
                        }`}
                      >
                        {/* Classic Book Chapter Header — strict monotonic sequence 0 -> 1 -> 2 */}
                        <header className="text-center">
                          <SequentialInkBlock
                            as="p"
                            order={activeDetails.chapterOrder}
                            revealedOrder={revealedOrder}
                            registerRef={registerBlockRef}
                            instant={revealAllInk}
                            reduce={reduce}
                            className="text-[10.5px] uppercase tracking-[0.26em] text-[#3A332C] sm:text-[11px] sm:tracking-[0.28em]"
                            style={{ fontFamily: "var(--font-serif)" }}
                          >
                            {isEn
                              ? `— CHAPTER ${activeDetails.chapterWord} —`
                              : `— CHAPTER ${activeDetails.chapterWord} · 第${activeDetails.chapterZh}章 —`}
                          </SequentialInkBlock>

                          <SequentialInkBlock
                            as="h3"
                            variant="title"
                            order={activeDetails.titleOrder}
                            revealedOrder={revealedOrder}
                            registerRef={registerBlockRef}
                            instant={revealAllInk}
                            reduce={reduce}
                            className="mt-4 text-[1.82rem] font-normal italic leading-[1.2] tracking-[0.015em] text-[#151311] text-balance sm:mt-5 sm:text-[2.65rem] sm:leading-[1.18]"
                            style={{ fontFamily: "var(--font-serif)" }}
                          >
                            {productName(pickedProduct, locale)}
                          </SequentialInkBlock>

                          {activeDetails.descriptor &&
                          activeDetails.descriptorOrder >= 0 ? (
                            <SequentialInkBlock
                              as="p"
                              order={activeDetails.descriptorOrder}
                              revealedOrder={revealedOrder}
                              registerRef={registerBlockRef}
                              instant={revealAllInk}
                              reduce={reduce}
                              className="mx-auto mt-4 max-w-[21rem] text-[0.9rem] italic leading-[1.82] text-[#4A4138] text-pretty sm:mt-5 sm:max-w-[23rem] sm:text-[0.94rem] sm:leading-[1.85]"
                              style={{ fontFamily: "var(--font-serif)" }}
                            >
                              「{activeDetails.descriptor}」
                            </SequentialInkBlock>
                          ) : null}
                        </header>

                        {/* Opening Story Section */}
                        <div
                          className="mt-10 space-y-4 text-justify text-[15px] leading-[1.98] tracking-[0.015em] text-[#181512] sm:mt-14 sm:text-[16px] sm:leading-[2.04]"
                          style={{ fontFamily: "var(--font-serif)" }}
                        >
                          {activeDetails.introParagraphs.map(
                            (paragraph, idx) => (
                              <SequentialInkBlock
                                key={`${pickedProduct.id}-intro-${idx}`}
                                order={activeDetails.introOrders[idx]}
                                revealedOrder={revealedOrder}
                                registerRef={registerBlockRef}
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
                              </SequentialInkBlock>
                            )
                          )}
                        </div>

                        {/* Literary dinkus (* * *) */}
                        {activeDetails.dinkusOrder >= 0 ? (
                          <SequentialInkBlock
                            as="p"
                            order={activeDetails.dinkusOrder}
                            revealedOrder={revealedOrder}
                            registerRef={registerBlockRef}
                            instant={revealAllInk}
                            reduce={reduce}
                            className="my-7 select-none text-center text-[11px] tracking-[0.75em] text-[#5B5146]/70 sm:my-8"
                          >
                            * * *
                          </SequentialInkBlock>
                        ) : null}

                        {/* Complete Full Story Body — guaranteed 100% sequential order */}
                        <div
                          className="space-y-4 text-justify text-[15px] leading-[2.0] tracking-[0.015em] text-[#221E1A] sm:text-[15.5px] sm:leading-[2.06]"
                          style={{ fontFamily: "var(--font-serif)" }}
                        >
                          {activeDetails.bodyParagraphs.map(
                            (paragraph, bIdx) => {
                              const isNearEnd =
                                bIdx >= activeDetails.bodyParagraphs.length - 3;
                              const isPoeticClosingLine =
                                isNearEnd &&
                                (isEn
                                  ? paragraph.length <= 72
                                  : paragraph.length <= 26);

                              return (
                                <SequentialInkBlock
                                  key={`${pickedProduct.id}-body-${bIdx}`}
                                  order={activeDetails.bodyOrders[bIdx]}
                                  revealedOrder={revealedOrder}
                                  registerRef={registerBlockRef}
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
                                </SequentialInkBlock>
                              );
                            }
                          )}
                        </div>

                        {/* Pure Branding Literary Colophon */}
                        <SequentialInkBlock
                          as="div"
                          order={activeDetails.colophonOrder}
                          revealedOrder={revealedOrder}
                          registerRef={registerBlockRef}
                          instant={revealAllInk}
                          reduce={reduce}
                          className="mt-14 pt-6"
                        >
                          <div className="border-t border-[#1A1714]/12 pt-6 text-right">
                            <p
                              className="text-[12.5px] italic tracking-[0.16em] text-[#2B2520]"
                              style={{ fontFamily: "var(--font-serif)" }}
                            >
                              — SWY · {isEn ? "Tidal Archive" : "潮汐檔案"}
                            </p>
                          </div>

                          <div className="mt-9 flex flex-col items-center gap-3.5 sm:mt-11 sm:gap-4">
                            <LocalizedLink
                              to={ROUTES.product(pickedProduct.id)}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCloseModalImmediate();
                              }}
                              className="swy-tap-clean swy-story-cta inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 border border-[#191613] bg-[#191613] px-8 py-3 text-[11px] font-medium uppercase tracking-[0.24em] text-[#F2ECE2] shadow-[0_10px_24px_rgba(25,22,19,0.24)] hover:bg-[#0D0B0A] sm:w-auto sm:min-w-[230px]"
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
                              className="swy-tap-clean inline-flex min-h-[44px] cursor-pointer items-center justify-center px-4 py-2 text-[10.5px] tracking-[0.2em] text-[#554B41] underline decoration-[#191613]/30 underline-offset-[6px] transition-[color,text-decoration-color,transform] duration-150 ease-out hover:text-[#151311] hover:decoration-[#151311] active:scale-[0.96]"
                              style={{ fontFamily: "var(--font-sans)" }}
                            >
                              {isEn
                                ? "Close this page & pick another"
                                : "合上這一頁，再拾一支"}
                            </button>
                          </div>

                          <p
                            className="mt-8 select-none text-center text-[11px] tracking-[0.22em] text-[#6E6459]/75 sm:mt-10 swy-tnum"
                            style={{ fontFamily: "var(--font-serif)" }}
                            aria-hidden="true"
                          >
                            {activeDetails.code}
                          </p>
                        </SequentialInkBlock>
                      </article>
                    </div>
                  </motion.div>

                  {/* Quiet floating scroll hint at viewport bottom — disappears once reader starts scrolling */}
                  <AnimatePresence>
                    {showScrollCue &&
                    leafHandedOver &&
                    !isClosingLeaf &&
                    paperFx?.mode !== "fold" ? (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 4 }}
                        transition={{ duration: 0.35 }}
                        className="pointer-events-none fixed left-1/2 z-30 -translate-x-1/2"
                        style={{
                          bottom: "max(1rem, env(safe-area-inset-bottom, 0px))",
                        }}
                        aria-hidden="true"
                      >
                        <span
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-[#08090D]/82 px-4 py-1.5 text-[10.5px] tracking-[0.2em] text-[#F2F0ED]/82 shadow-[0_8px_24px_rgba(0,0,0,0.55)] backdrop-blur-md"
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

          {/* 3D Three.js physical cotton paper unfold / fold-up transition overlay */}
          {paperFx ? (
            <Suspense fallback={null}>
              <LazyPaperUnfoldStage
                key={paperFx.id}
                mode={paperFx.mode}
                src="/shore/book-paper-texture.webp"
                seed={paperFx.seed}
                targetRect={paperFx.targetRect}
                onHandover={handlePaperFxHandover}
                onComplete={handlePaperFxComplete}
              />
            </Suspense>
          ) : null}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
