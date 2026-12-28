import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router";
import { CollectionGrid } from "./CollectionGrid";
import { BrandDNA } from "./BrandDNA";
import { BrandVision } from "./BrandVision";
import { AcetateReveal } from "./AcetateReveal";
import { ConversionSection } from "./ConversionSection";
import { ArchiveFooter } from "./ArchiveFooter";
import { CinematicHeroV68 } from "./CinematicHeroV68";
import { SECTION_IDS } from "../constants/landingSectionIds";
import { useDriftShoreModal } from "../context/DriftShoreModalContext";

const HASH_IDS = new Set<string>(Object.values(SECTION_IDS));
const SHORE_AUTO_SESSION_KEY = "swy-shore-auto-opened-v1";

function useLandingHashAlign() {
  const { pathname, hash } = useLocation();
  useLayoutEffect(() => {
    if (pathname !== "/" && pathname !== "/landing") return;
    const id = hash.replace(/^#/, "");
    if (!id || !HASH_IDS.has(id)) return;
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "auto" });
    };
    const raf = requestAnimationFrame(() => requestAnimationFrame(run));
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [pathname, hash]);
}

/**
 * Automatically opens the standalone Shoreline Bottle Popup once per session
 * right as the visitor finishes scrolling through the WebGL Hero.
 * Respects direct hash navigation (never interrupts users jumping straight to a section).
 */
function useHeroEndShoreTrigger() {
  const { pathname, hash } = useLocation();
  const { openShoreModal } = useDriftShoreModal();
  const hasScrolledInHeroRef = useRef(false);
  const startedAtHeroRef = useRef(false);
  const triggeredRef = useRef(false);

  useEffect(() => {
    if (pathname !== "/" && pathname !== "/landing") return;
    if (hash) return;

    try {
      if (window.sessionStorage.getItem(SHORE_AUTO_SESSION_KEY) === "1") {
        triggeredRef.current = true;
        return;
      }
    } catch {
      // ignore storage access issues
    }

    if (window.scrollY < 240) {
      startedAtHeroRef.current = true;
    }

    let timer: number | null = null;

    const onScroll = () => {
      if (triggeredRef.current) return;
      const archiveEl = document.getElementById(SECTION_IDS.archive);
      if (!archiveEl) return;

      const y = window.scrollY;
      const vh = window.innerHeight;
      const rect = archiveEl.getBoundingClientRect();

      // Record that the visitor actually traveled through the Hero first
      if (y > 60 && rect.top > vh * 0.2) {
        hasScrolledInHeroRef.current = true;
      }

      // Right as the Hero ends and the shoreline meets the collection
      if (
        (hasScrolledInHeroRef.current || startedAtHeroRef.current) &&
        y > 120 &&
        rect.top <= vh * 0.32 &&
        rect.top >= -vh * 0.95
      ) {
        triggeredRef.current = true;
        try {
          window.sessionStorage.setItem(SHORE_AUTO_SESSION_KEY, "1");
        } catch {
          // ignore
        }
        timer = window.setTimeout(() => {
          openShoreModal();
        }, 140);
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [pathname, hash, openShoreModal]);
}

export function LandingPage() {
  useLandingHashAlign();
  useHeroEndShoreTrigger();

  return (
    <div className="relative w-full">
      <CinematicHeroV68 />
      <div id={SECTION_IDS.archive} className="landing-scroll-target relative z-0">
        <CollectionGrid />
      </div>
      <div id={SECTION_IDS.storyContinue} className="landing-scroll-target relative z-0">
        <BrandDNA />
        <BrandVision />
      </div>
      <AcetateReveal />
      <ConversionSection />
      <ArchiveFooter />
    </div>
  );
}
