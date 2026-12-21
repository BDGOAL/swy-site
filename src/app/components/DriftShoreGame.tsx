import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { products, type Product } from "../data/products";
import { getLocalizedElevatorPitch } from "../data/collectionElevatorPitches";
import { resolveProductCardImage } from "../lib/productImages";
import {
  productDescriptor,
  productName,
  productPriceDisplay,
  productTheme,
} from "../lib/productLocale";
import { SECTION_IDS } from "../constants/landingSectionIds";
import { ROUTES } from "../constants/routes";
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
 * No glowing map pins or noisy rings — the photograph itself remains clean and uninterrupted.
 */
const SHORE_HOTSPOTS: readonly BottleHotspot[] = [
  { code: "01", x: 15.0, y: 69.0, w: 16.0, h: 16.0 },
  { code: "02", x: 19.8, y: 50.5, w: 13.5, h: 12.5 },
  { code: "03", x: 39.0, y: 58.2, w: 14.5, h: 14.0 },
  { code: "04", x: 51.5, y: 74.5, w: 15.5, h: 15.0 },
  { code: "05", x: 56.0, y: 38.8, w: 12.5, h: 11.5, labelBelow: true },
  { code: "06", x: 65.0, y: 49.5, w: 13.5, h: 12.5 },
  { code: "07", x: 77.2, y: 62.5, w: 15.5, h: 14.0 },
  { code: "08", x: 87.2, y: 43.2, w: 13.5, h: 12.5, labelBelow: true },
] as const;

function shuffleProducts(source: readonly Product[]): Product[] {
  const arr = [...source];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

type ShorePhase = "shore" | "picking" | "revealed";

/**
 * Quiet monochrome shoreline interaction aligned with SWY Brand Guideline 2026:
 * zero glowing pins, zero gold ornament, pure silver-halide photography and quiet typography.
 */
export function DriftShoreGame() {
  const { locale } = useLanguage();
  const isEn = locale === "en";
  const reduce = usePrefersReducedMotion();

  const [tideMapping, setTideMapping] = useState<Product[]>(() => shuffleProducts(products));
  const [tideCycle, setTideCycle] = useState(0);
  const [phase, setPhase] = useState<ShorePhase>("shore");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [pickedSpotIdx, setPickedSpotIdx] = useState<number | null>(null);
  const [discoveredSpots, setDiscoveredSpots] = useState<number[]>([]);
  const pickTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pickTimerRef.current !== null) {
        window.clearTimeout(pickTimerRef.current);
      }
    };
  }, []);

  const clearTimer = () => {
    if (pickTimerRef.current !== null) {
      window.clearTimeout(pickTimerRef.current);
      pickTimerRef.current = null;
    }
  };

  const handlePickBottle = useCallback(
    (spotIdx: number) => {
      if (phase !== "shore") return;
      clearTimer();
      setPickedSpotIdx(spotIdx);
      setHoveredIdx(spotIdx);
      setDiscoveredSpots((prev) => (prev.includes(spotIdx) ? prev : [...prev, spotIdx]));

      // Preload the chosen bottle portrait immediately during the zoom transition
      const picked = tideMapping[spotIdx];
      if (picked) {
        const card = resolveProductCardImage({ productName: picked.name });
        if (card?.url) {
          const preload = new Image();
          preload.src = card.url;
        }
      }

      if (reduce) {
        setPhase("revealed");
        return;
      }

      setPhase("picking");
      pickTimerRef.current = window.setTimeout(() => {
        setPhase("revealed");
      }, 420);
    },
    [phase, reduce, tideMapping]
  );

  const handleBackToShore = useCallback(() => {
    clearTimer();
    setPhase("shore");
    setHoveredIdx(null);
  }, []);

  const handleNewTide = useCallback(() => {
    clearTimer();
    setPhase("shore");
    setHoveredIdx(null);
    setPickedSpotIdx(null);
    setDiscoveredSpots([]);
    setTideMapping((prev) => shuffleProducts(prev));
    setTideCycle((n) => n + 1);
  }, []);

  const pickedProduct = pickedSpotIdx !== null ? tideMapping[pickedSpotIdx] ?? null : null;
  const activeSpot =
    pickedSpotIdx !== null
      ? SHORE_HOTSPOTS[pickedSpotIdx]
      : hoveredIdx !== null
        ? SHORE_HOTSPOTS[hoveredIdx]
        : null;

  const activeDetails = useMemo(() => {
    if (!pickedProduct || pickedSpotIdx === null) return null;
    const img = resolveProductCardImage({ productName: pickedProduct.name });
    const pitch = getLocalizedElevatorPitch(pickedProduct.id, locale);
    const descriptor = productDescriptor(pickedProduct, locale);
    const family = productTheme(pickedProduct, locale);
    const price = productPriceDisplay(pickedProduct, locale) || "HK$1,280.00";
    const notesList = [
      ...(pickedProduct.notes?.top?.[locale]?.slice(0, 1) || []),
      ...(pickedProduct.notes?.heart?.[locale]?.slice(0, 1) || []),
      ...(pickedProduct.notes?.base?.[locale]?.slice(0, 2) || []),
    ].filter(Boolean);

    return {
      code: SHORE_HOTSPOTS[pickedSpotIdx]?.code ?? "01",
      img,
      pitch,
      descriptor,
      family,
      price,
      notesList,
    };
  }, [pickedProduct, pickedSpotIdx, locale]);

  return (
    <section
      id={SECTION_IDS.driftDraw}
      className="landing-scroll-target relative w-full overflow-hidden"
      style={{
        backgroundColor: "var(--swy-mono-bg)",
        color: "var(--swy-mono-ink-1)",
        borderBottom: "1px solid var(--swy-mono-border)",
      }}
      aria-labelledby="drift-shore-heading"
    >
      <div className="mx-auto w-full max-w-[1440px] px-4 pb-20 pt-24 sm:px-6 md:px-10 md:pb-28 md:pt-28 lg:px-14 lg:pb-32 lg:pt-32">
        {/* Native SWY quiet editorial header (matches BrandDNA & AcetateReveal proportions) */}
        <div className="mb-10 flex flex-col gap-4 md:mb-12 md:flex-row md:items-end md:justify-between">
          <div className="max-w-[34rem]">
            <p
              className="mb-4 text-[10px] uppercase tracking-[0.28em]"
              style={{
                fontFamily: "var(--font-sans)",
                color: "var(--swy-mono-ink-3)",
              }}
            >
              {isEn ? "The Shore" : "潮退之後"}
            </p>
            <h2
              id="drift-shore-heading"
              className="text-[1.5rem] font-normal leading-[1.32] tracking-[0.02em] sm:text-[1.7rem] md:text-[1.9rem]"
              style={{
                fontFamily: "var(--font-sans)",
                color: "var(--swy-mono-ink-1)",
              }}
            >
              {isEn
                ? "Pick up one bottle from the shore."
                : "在岸邊，拾起一支漂流瓶。"}
            </h2>
          </div>

          <p
            className="max-w-[26rem] text-[0.875rem] leading-[1.75]"
            style={{
              fontFamily: "var(--font-sans)",
              color: "var(--swy-mono-ink-2)",
            }}
          >
            {isEn
              ? "Eight bottles rest along the wet black sand, each holding an unnamed scent memory."
              : "八支玻璃瓶落在潮線與黑砂之間，各自封存著一段氣味記憶。輕點任一支拾起。"}
          </p>
        </div>

        {/* Interactive Monochrome Stage */}
        <AnimatePresence mode="wait" initial={false}>
          {phase !== "revealed" ? (
            <motion.div
              key={`shore-${tideCycle}`}
              initial={reduce ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0.12 : 0.36, ease: EDITORIAL_EASE }}
            >
              {/* Clean Exhibition Plate — full 16:9 shoreline visible on mobile & desktop, zero cropping */}
              <div
                className="p-1.5 sm:p-2 md:p-3"
                style={{
                  border: "1px solid var(--swy-mono-border)",
                  backgroundColor: "var(--swy-mono-surface)",
                }}
              >
                <div className="swy-keep-dark relative aspect-[16/9] w-full overflow-hidden bg-[#06070A]">
                    <motion.div
                      className="relative h-full w-full will-change-transform"
                      style={{
                        transformOrigin: activeSpot
                          ? `${activeSpot.x}% ${activeSpot.y}%`
                          : "50% 50%",
                      }}
                      animate={
                        phase === "picking" && !reduce
                          ? {
                              scale: 1.24,
                              opacity: 0.12,
                              filter: "brightness(0.65) blur(3px)",
                            }
                          : {
                              scale: 1,
                              opacity: 1,
                              filter: "brightness(1) blur(0px)",
                            }
                      }
                      transition={{ duration: 0.42, ease: EDITORIAL_EASE }}
                    >
                      {/* Silver-halide monochrome shoreline photograph matching SWY 35mm product tones */}
                      <img
                        src="/shore/drift-shore-35mm.webp"
                        alt={
                          isEn
                            ? "Eight clear glass message bottles resting on wet volcanic black sand"
                            : "八支玻璃漂流瓶散落在濕潤黑砂岸邊的黑白銀鹽攝影"
                        }
                        width={1344}
                        height={756}
                        className="block h-full w-full select-none object-cover object-center [filter:grayscale(0.92)_contrast(1.06)_brightness(0.92)]"
                        draggable={false}
                      />

                      {/* Subtle silver sheen drift */}
                      <div
                        className="swy-shore-sheen pointer-events-none absolute inset-0"
                        aria-hidden="true"
                      />

                      {/* Quiet darkroom focus pool: softly dims surroundings when hovering a bottle */}
                      <div
                        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
                        style={{
                          opacity: hoveredIdx !== null ? 1 : 0.3,
                          background:
                            hoveredIdx !== null && SHORE_HOTSPOTS[hoveredIdx]
                              ? `radial-gradient(circle 165px at ${SHORE_HOTSPOTS[hoveredIdx].x}% ${SHORE_HOTSPOTS[hoveredIdx].y}%, rgba(248, 248, 249, 0.08) 0%, rgba(10, 10, 10, 0.02) 38%, rgba(6, 6, 8, 0.56) 100%)`
                              : "radial-gradient(ellipse 92% 88% at 50% 55%, transparent 58%, rgba(6, 6, 8, 0.38) 100%)",
                        }}
                        aria-hidden="true"
                      />

                      {/* 8 Invisible Calibrated Bottle Hitboxes — zero dots, only subtle white-ink caption on hover */}
                      {SHORE_HOTSPOTS.map((spot, idx) => {
                        const isHovered = hoveredIdx === idx;
                        const isDiscovered = discoveredSpots.includes(idx);

                        return (
                          <button
                            key={spot.code}
                            type="button"
                            onMouseEnter={() => setHoveredIdx(idx)}
                            onMouseLeave={() =>
                              setHoveredIdx((cur) => (cur === idx ? null : cur))
                            }
                            onFocus={() => setHoveredIdx(idx)}
                            onBlur={() =>
                              setHoveredIdx((cur) => (cur === idx ? null : cur))
                            }
                            onClick={() => handlePickBottle(idx)}
                            aria-label={
                              isEn
                                ? `Pick up bottle ${spot.code} from the shore`
                                : `拾起岸邊第 ${spot.code} 支漂流瓶`
                            }
                            className="group absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer bg-transparent p-0 focus-visible:outline-1 focus-visible:outline-white/60"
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
                            {/* Whisper-quiet white-ink caption, visible only on hover or keyboard focus */}
                            <span
                              className={`pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-1 text-[10px] uppercase tracking-[0.24em] text-[#F8F8F9] transition-all duration-300 swy-tnum ${
                                spot.labelBelow
                                  ? "top-[calc(100%-2px)]"
                                  : "bottom-[calc(100%-2px)]"
                              } ${
                                isHovered
                                  ? "translate-y-0 opacity-100"
                                  : "translate-y-1 opacity-0"
                              }`}
                              style={{
                                fontFamily: "var(--font-sans)",
                                textShadow: "0 1px 12px rgba(0, 0, 0, 0.9)",
                              }}
                              aria-hidden="true"
                            >
                              {spot.code} —{" "}
                              {isDiscovered
                                ? isEn
                                  ? "Revisit"
                                  : "重拾"
                                : isEn
                                  ? "Pick up"
                                  : "拾起"}
                            </span>

                            {/* Ultra-subtle 1px underline trace only when hovered */}
                            <span
                              className={`pointer-events-none absolute left-1/2 top-[calc(50%+22px)] h-[1px] -translate-x-1/2 bg-[#F8F8F9]/55 transition-all duration-300 ${
                                isHovered ? "w-8 opacity-100" : "w-0 opacity-0"
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        );
                      })}
                    </motion.div>
                </div>
              </div>

              {/* Quiet caption bar matching original SWY micro-typography */}
              <div
                className="mt-4 flex flex-col items-start justify-between gap-2 text-[11px] tracking-[0.14em] sm:flex-row sm:items-center swy-tnum"
                style={{
                  fontFamily: "var(--font-sans)",
                  color: "var(--swy-mono-ink-3)",
                }}
              >
                <p>
                  <span className="hidden sm:inline">
                    {isEn
                      ? "Move across the shoreline and select any bottle."
                      : "移動游標至任一支瓶身，輕點即可拾起。"}
                  </span>
                  <span className="sm:hidden">
                    {isEn
                      ? "Tap any bottle along the shore to pick it up."
                      : "輕點岸邊任一支漂流瓶即可拾起。"}
                  </span>
                </p>

                <div className="flex items-center gap-6">
                  {discoveredSpots.length > 0 ? (
                    <span>
                      {discoveredSpots.length} / {SHORE_HOTSPOTS.length}
                    </span>
                  ) : null}

                  <button
                    type="button"
                    onClick={handleNewTide}
                    className="cursor-pointer border-b border-transparent pb-0.5 uppercase tracking-[0.2em] transition-colors duration-300 hover:border-current focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-current"
                    style={{ color: "var(--swy-mono-ink-2)" }}
                  >
                    {isEn ? "New tide" : "重新漲潮"}
                  </button>
                </div>
              </div>
            </motion.div>
          ) : pickedProduct && activeDetails ? (
            /* Editorial Book-Spread Reveal — matches BrandDNA & ConversionSection aesthetic */
            <motion.div
              key={`revealed-${pickedProduct.id}-${pickedSpotIdx}`}
              initial={reduce ? { opacity: 1 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0.14 : 0.48, ease: EDITORIAL_EASE }}
              className="grid grid-cols-12 items-center gap-y-10 md:gap-x-12 lg:gap-x-16"
            >
              {/* Left: Pure 35mm Silver-Halide Bottle Photograph (5 cols) */}
              <div className="col-span-12 md:col-span-5">
                <div
                  className="mx-auto max-w-[360px] overflow-hidden md:mx-0 md:max-w-none"
                  style={{ border: "1px solid var(--swy-mono-border)" }}
                >
                  <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#08090C]">
                    {activeDetails.img ? (
                      <motion.img
                        src={activeDetails.img.url}
                        alt={activeDetails.img.alt || pickedProduct.name}
                        initial={
                          reduce
                            ? false
                            : { filter: "brightness(0.55) blur(3px)", scale: 1.03 }
                        }
                        animate={{
                          filter: "brightness(0.95) blur(0px)",
                          scale: 1,
                        }}
                        transition={{ duration: reduce ? 0 : 0.75, ease: EDITORIAL_EASE }}
                        className="h-full w-full object-cover object-center"
                      />
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Right: Quiet Monograph Slip (7 cols) */}
              <div className="col-span-12 md:col-span-7">
                <p
                  className="text-[10px] uppercase tracking-[0.28em] swy-tnum"
                  style={{
                    fontFamily: "var(--font-sans)",
                    color: "var(--swy-mono-ink-3)",
                  }}
                >
                  {isEn
                    ? `Bottle ${activeDetails.code} · From the Shore`
                    : `漂流瓶 ${activeDetails.code} · 岸邊所拾`}
                </p>

                <h3
                  className="mt-4 text-[1.75rem] font-normal leading-[1.25] tracking-[0.02em] sm:text-[2.1rem]"
                  style={{
                    fontFamily: "var(--font-sans)",
                    color: "var(--swy-mono-ink-1)",
                  }}
                >
                  {productName(pickedProduct, locale)}
                </h3>

                <p
                  className="mt-2 text-[11px] uppercase tracking-[0.2em]"
                  style={{
                    fontFamily: "var(--font-sans)",
                    color: "var(--swy-mono-ink-3)",
                  }}
                >
                  {activeDetails.family}
                </p>

                <blockquote
                  className="mt-7 max-w-[30rem] pl-4 text-[0.98rem] leading-[1.82] text-pretty"
                  style={{
                    fontFamily: "var(--font-serif)",
                    color: "var(--swy-mono-ink-1)",
                    borderLeft: "1px solid var(--swy-mono-border-strong)",
                  }}
                >
                  「{activeDetails.pitch || activeDetails.descriptor}」
                </blockquote>

                {activeDetails.descriptor &&
                activeDetails.descriptor !== activeDetails.pitch ? (
                  <p
                    className="mt-4 max-w-[32rem] text-[0.875rem] leading-[1.78]"
                    style={{
                      fontFamily: "var(--font-sans)",
                      color: "var(--swy-mono-ink-2)",
                    }}
                  >
                    {activeDetails.descriptor}
                  </p>
                ) : null}

                {activeDetails.notesList.length > 0 ? (
                  <p
                    className="mt-7 pt-5 text-[12px] tracking-[0.1em]"
                    style={{
                      fontFamily: "var(--font-sans)",
                      color: "var(--swy-mono-ink-2)",
                      borderTop: "1px solid var(--swy-mono-border)",
                    }}
                  >
                    {activeDetails.notesList.join(" · ")}
                  </p>
                ) : null}

                <p
                  className="mt-3 text-[12px] tracking-[0.12em] swy-tnum"
                  style={{
                    fontFamily: "var(--font-sans)",
                    color: "var(--swy-mono-ink-3)",
                  }}
                >
                  {activeDetails.price} · 100ml
                </p>

                {/* Native SWY understated buttons (matching ConversionSection) */}
                <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:gap-5">
                  <LocalizedLink
                    to={ROUTES.product(pickedProduct.id)}
                    className="inline-flex min-h-[46px] items-center justify-center px-7 py-3 text-[10.5px] font-medium uppercase tracking-[0.22em] transition-colors duration-300"
                    style={{
                      fontFamily: "var(--font-sans)",
                      backgroundColor: "var(--swy-mono-btn-bg)",
                      color: "var(--swy-mono-btn-ink)",
                      border: "1px solid var(--swy-mono-border-strong)",
                    }}
                  >
                    {isEn ? "Read this story" : "閱讀這支故事"}
                  </LocalizedLink>

                  <button
                    type="button"
                    onClick={handleBackToShore}
                    className="inline-flex min-h-[46px] cursor-pointer items-center justify-center px-5 py-3 text-[10.5px] uppercase tracking-[0.2em] underline underline-offset-[6px] transition-opacity duration-300 hover:opacity-100"
                    style={{
                      fontFamily: "var(--font-sans)",
                      color: "var(--swy-mono-ink-2)",
                      textDecorationColor: "var(--swy-mono-border-strong)",
                    }}
                  >
                    {isEn ? "Return to shore" : "回到岸邊"}
                  </button>
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </section>
  );
}
