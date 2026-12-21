import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../context/LanguageContext";
import { SECTION_IDS } from "../constants/landingSectionIds";
import { ROUTES } from "../constants/routes";
import { LocalizedLink } from "./LocalizedLink";
import { initSwyDepthShader, type SwyDepthShaderHandle } from "./hero/swyDepthShader";
import "./CinematicHeroV68.css";

const LOGO = "https://cdn.shopify.com/s/files/1/0268/0098/0048/files/SWY-fif-05.png?v=1776831372";

const CHAPTER_STOPS = [0.0, 0.36, 0.625, 0.88] as const;

const HERO_COPY = {
  zh: {
    ariaLabel: "SWY 品牌故事",
    eyebrow: "故事終有彼岸",
    skipToCollection: "選集",
    scrollHint: "向下閱讀",
    cues: [
      {
        code: "01",
        label: "破水 · BREAKING THE SURFACE",
        copy: "每一縷香氣，都帶著你的一部分，從深海浮向尚未相識的世界。",
      },
      {
        code: "02",
        label: "抵岸 · THE ARRIVAL",
        copy: "而有時，我們交託出去的心事，會越過浪湧抵達比想像中更遠的岸。",
      },
      {
        code: "03",
        label: "相遇 · THE CONNECTION",
        copy: "在世界某個角落，總有人會在你的故事裡，找到一點自己的影子。",
        note: "潮水退去後，漂流而來的記憶在濕潤黑砂與銀鹽微光裡定影成形，成為 SWY 的真實香氣。",
      },
    ],
    ctaExplore: "探索選香",
    ctaBottle: "閱讀《The Last Snow》",
    productMeta: "木質花香調 · 淡香精 100ml · HK$1,280",
    stageLabels: ["水下窺光", "破水而出", "潮退濕砂", "真瓶定格"],
    chapterAria: "章節進度",
  },
  en: {
    ariaLabel: "SWY brand film",
    eyebrow: "A STORY FINDS ITS SHORE",
    skipToCollection: "Collection",
    scrollHint: "SCROLL TO EXPLORE",
    cues: [
      {
        code: "01",
        label: "BREAKING THE SURFACE",
        copy: "Every scent carries a part of you, rising from deep water into a world you've yet to know.",
      },
      {
        code: "02",
        label: "THE ARRIVAL",
        copy: "And sometimes, the things we let go travel further than we ever imagined.",
      },
      {
        code: "03",
        label: "THE CONNECTION",
        copy: "Somewhere, someone will find a little of themselves in your story.",
        note: "As the tide recedes, a drifting memory settles onto wet black sand and develops into SWY's real fragrance.",
      },
    ],
    ctaExplore: "Explore Collection",
    ctaBottle: "Read The Last Snow",
    productMeta: "Woody Floral · Eau de Parfum 100ml · HK$1,280",
    stageLabels: ["Submerged Light", "Breaking Surface", "Wet Black Sand", "SWY Flacon"],
    chapterAria: "Story chapters",
  },
} as const;

function punctuationClauses(copy: string): string[] {
  return copy
    .split(/(?<=[，。！？；、,.!?;:])\s*/u)
    .map((part) => part.trim())
    .filter(Boolean);
}

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const ramp = (x: number, a: number, b: number) => {
  const v = clamp((x - a) / (b - a));
  return v * v * (3 - 2 * v);
};

export function CinematicHeroV68() {
  const { locale } = useLanguage();
  const lang = locale === "en" ? "en" : "zh";
  const copy = HERO_COPY[lang];

  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dustRef = useRef<HTMLDivElement>(null);
  const shaderRef = useRef<SwyDepthShaderHandle | null>(null);

  const [reduceMotion, setReduceMotion] = useState(false);
  const [webglReady, setWebglReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [activeStage, setActiveStage] = useState(0);

  // Direct DOM refs for 60/120fps silky animation without React re-render overhead
  const openingRef = useRef<HTMLDivElement>(null);
  const cue0Ref = useRef<HTMLDivElement>(null);
  const cue1Ref = useRef<HTMLDivElement>(null);
  const cue2Ref = useRef<HTMLDivElement>(null);
  const scrollHintRef = useRef<HTMLDivElement>(null);
  const meterFillRef = useRef<HTMLSpanElement>(null);
  const meterLabelRef = useRef<HTMLSpanElement>(null);
  const chromeTopRef = useRef<HTMLDivElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);

  const langRef = useRef(lang);
  langRef.current = lang;
  const activeStageRef = useRef(0);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setReduceMotion(mq.matches);
    updateMotion();
    mq.addEventListener("change", updateMotion);
    return () => mq.removeEventListener("change", updateMotion);
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section) return;

    let shader: SwyDepthShaderHandle | null = null;
    if (!reduceMotion && canvas) {
      shader = initSwyDepthShader(canvas, "/hero/v68");
      shaderRef.current = shader;
      if (!shader) setWebglFailed(true);
    }

    let rafId = 0;
    let rawP = 0;
    let smoothP = 0;
    let smoothVel = 0;
    let targetPx = 0;
    let targetPy = 0;
    let curPx = 0;
    let curPy = 0;
    let firstFrameSignaled = false;
    const startTs = performance.now();
    let lastTs = startTs;

    const measureScroll = () => {
      const distance = Math.max(1, section.offsetHeight - window.innerHeight);
      rawP = clamp(-section.getBoundingClientRect().top / distance, 0, 1);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      targetPx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      targetPy = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };

    const onPointerLeave = () => {
      targetPx = 0;
      targetPy = 0;
    };

    // Staggered editorial line choreography: enters gently upward with subtle optical focus,
    // exits crisply & shorter than enter (per better-motion principles)
    const applyEditorialCue = (
      container: HTMLDivElement | null,
      p: number,
      enterStart: number,
      enterEnd: number,
      exitStart: number | null,
      exitEnd: number | null,
      interactive = false
    ) => {
      if (!container) return;
      const enterBase = ramp(p, enterStart, enterEnd);
      const exitBase = exitStart !== null && exitEnd !== null ? 1 - ramp(p, exitStart, exitEnd) : 1;
      const overall = clamp(enterBase * exitBase, 0, 1);

      container.style.visibility = overall < 0.006 ? "hidden" : "visible";
      container.style.opacity = overall.toFixed(3);
      if (interactive) {
        container.style.pointerEvents = overall > 0.55 ? "auto" : "none";
      }

      const staggerItems = container.querySelectorAll<HTMLElement>("[data-stagger]");
      staggerItems.forEach((item) => {
        const idx = Number(item.dataset.stagger || 0);
        const offset = idx * 0.0085;
        const itemEnter = ramp(p, enterStart + offset, enterEnd + offset * 0.85);
        const itemExit =
          exitStart !== null && exitEnd !== null
            ? 1 - ramp(p, exitStart + idx * 0.003, exitEnd + idx * 0.003)
            : 1;
        const a = clamp(itemEnter * itemExit, 0, 1);
        const isExiting = exitStart !== null && p > exitStart;
        const shiftY = isExiting ? -(1 - itemExit) * 9 : (1 - itemEnter) * 13;
        const blurPx = (1 - a) * 2.8;

        item.style.opacity = a.toFixed(3);
        item.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0)`;
        item.style.filter = blurPx > 0.18 ? `blur(${blurPx.toFixed(2)}px)` : "none";
      });
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) * 0.001));
      lastTs = now;

      measureScroll();
      const diff = rawP - smoothP;
      if (reduceMotion || Math.abs(diff) > 0.30) {
        smoothP = rawP;
      } else {
        // Frame-rate independent exponential damping (silky & crisp at 60Hz and 120Hz)
        const factor = 1 - Math.exp(-13.5 * dt);
        smoothP += diff * factor;
      }
      if (Math.abs(rawP - smoothP) < 0.00035) smoothP = rawP;

      const instantVel = clamp(Math.abs(diff) * 13, 0, 1);
      smoothVel += (instantVel - smoothVel) * (1 - Math.exp(-8.5 * dt));

      const ptrFactor = 1 - Math.exp(-4.2 * dt);
      curPx += (targetPx - curPx) * ptrFactor;
      curPy += (targetPy - curPy) * ptrFactor;

      const isMob = window.innerWidth <= 767;
      const timeSec = (now - startTs) * 0.001;
      // Smooth 1.25s opening lens settle on initial entry
      const introT = reduceMotion ? 1 : clamp(timeSec / 1.25, 0, 1);
      const p = smoothP;

      let elev = -2.4 + 3.2 * ramp(p, 0, 0.72);
      if (shader) {
        const res = shader.renderFrame(p, smoothVel, timeSec, introT, curPx, curPy, isMob);
        elev = res.elev;
        if (res.firstReady && !firstFrameSignaled) {
          firstFrameSignaled = true;
          setWebglReady(true);
        }
      }

      // Opening title beat (0.00 -> 0.21)
      if (openingRef.current) {
        const openAlpha = 1 - ramp(p, 0.09, 0.20);
        const yOut = (1 - openAlpha) * -12;
        const blurOut = (1 - openAlpha) * 3.0;
        openingRef.current.style.opacity = openAlpha.toFixed(3);
        openingRef.current.style.visibility = openAlpha < 0.006 ? "hidden" : "visible";
        openingRef.current.style.transform = `translate3d(0, ${yOut.toFixed(1)}px, 0)`;
        openingRef.current.style.filter = blurOut > 0.2 ? `blur(${blurOut.toFixed(2)}px)` : "none";
      }

      // 3 Editorial narrative beats synced to shader scenes (and cleanly receding on final exit curtain)
      const finalFade = 1 - ramp(p, 0.94, 0.995);
      applyEditorialCue(cue0Ref.current, p, 0.215, 0.295, 0.435, 0.495);
      applyEditorialCue(cue1Ref.current, p, 0.525, 0.595, 0.695, 0.742);
      applyEditorialCue(cue2Ref.current, p, 0.755, 0.818, 0.96, 0.996, true);

      if (scrollHintRef.current) {
        const hintAlpha = (1 - ramp(p, 0.01, 0.13)) * ramp(timeSec, 0.45, 1.15);
        scrollHintRef.current.style.opacity = hintAlpha.toFixed(3);
      }

      if (chromeTopRef.current) {
        chromeTopRef.current.style.opacity = finalFade.toFixed(3);
      }
      if (hudRef.current) {
        hudRef.current.style.opacity = finalFade.toFixed(3);
      }

      if (dustRef.current && !reduceMotion) {
        const dustY = -p * 54 + Math.sin(timeSec * 0.42) * 5;
        const dustX = curPx * -10;
        const dustOpacity = (0.20 + (1 - ramp(p, 0.55, 0.85)) * 0.24) * finalFade;
        dustRef.current.style.transform = `translate3d(${dustX.toFixed(1)}px, ${dustY.toFixed(1)}px, 0)`;
        dustRef.current.style.opacity = dustOpacity.toFixed(3);
      }

      if (meterFillRef.current) {
        meterFillRef.current.style.transform = `scaleX(${Math.max(0.03, p).toFixed(4)})`;
      }

      const stageIdx = p < 0.24 ? 0 : p < 0.50 ? 1 : p < 0.74 ? 2 : 3;
      if (stageIdx !== activeStageRef.current) {
        activeStageRef.current = stageIdx;
        setActiveStage(stageIdx);
      }

      const curCopy = HERO_COPY[langRef.current];
      if (meterLabelRef.current) {
        const depthStr =
          stageIdx === 3
            ? "SWY"
            : stageIdx === 2
              ? "0.0m"
              : `${elev < 0 ? elev.toFixed(1) : "0.0"}m`;
        meterLabelRef.current.textContent = `${depthStr} · ${curCopy.stageLabels[stageIdx]}`;
      }

      rafId = requestAnimationFrame(tick);
    };

    measureScroll();
    smoothP = rawP;
    rafId = requestAnimationFrame(tick);

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
      if (shader) {
        shader.destroy();
        shaderRef.current = null;
      }
    };
  }, [reduceMotion]);

  const glideRafRef = useRef<number>(0);

  const glideScrollTo = (targetY: number, durationMs = 760) => {
    cancelAnimationFrame(glideRafRef.current);
    const dest = Math.max(0, Math.round(targetY));
    if (reduceMotion) {
      window.scrollTo(0, dest);
      return;
    }
    const startY = window.scrollY;
    const delta = dest - startY;
    if (Math.abs(delta) < 2) return;

    const startTime = performance.now();
    const cancelOnUserInput = () => {
      cancelAnimationFrame(glideRafRef.current);
      cleanup();
    };
    const cleanup = () => {
      window.removeEventListener("wheel", cancelOnUserInput);
      window.removeEventListener("touchstart", cancelOnUserInput);
      window.removeEventListener("keydown", cancelOnUserInput);
    };
    window.addEventListener("wheel", cancelOnUserInput, { passive: true });
    window.addEventListener("touchstart", cancelOnUserInput, { passive: true });
    window.addEventListener("keydown", cancelOnUserInput, { passive: true });

    const easeInOutCubic = (t: number) =>
      t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    const step = (now: number) => {
      const t = clamp((now - startTime) / durationMs, 0, 1);
      window.scrollTo(0, Math.round(startY + delta * easeInOutCubic(t)));
      if (t < 1) {
        glideRafRef.current = requestAnimationFrame(step);
      } else {
        cleanup();
      }
    };
    glideRafRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    return () => cancelAnimationFrame(glideRafRef.current);
  }, []);

  const scrollToArchive = () => {
    const target = document.getElementById(SECTION_IDS.archive);
    if (!target) return;
    const targetTop = target.getBoundingClientRect().top + window.scrollY;
    glideScrollTo(targetTop, 820);
  };

  const jumpToChapter = (chapterIndex: number) => {
    const section = sectionRef.current;
    if (!section) return;
    const distance = Math.max(1, section.offsetHeight - window.innerHeight);
    const sectionTop = section.getBoundingClientRect().top + window.scrollY;
    const targetTop = sectionTop + distance * CHAPTER_STOPS[chapterIndex];
    glideScrollTo(targetTop, 740);
  };

  return (
    <section
      ref={sectionRef}
      className={`swy-v68 swy-v68--${lang} ${webglReady ? "is-ready" : ""}`}
      aria-label={copy.ariaLabel}
    >
      <div className="swy-v68__stage">
        <h1 className="sr-only">
          {lang === "en"
            ? "SWY Parfums — A Story Finds Its Shore"
            : "SWY Parfums — 故事終有彼岸"}
        </h1>
        {/* Instant first-paint backdrop & reduced-motion / no-WebGL fallback */}
        <img
          src={
            reduceMotion || webglFailed
              ? "/hero/v68/scene-4-swy-shore.jpg"
              : "/hero/v68/scene-u1-underwater.jpg"
          }
          alt=""
          aria-hidden="true"
          width={1344}
          height={756}
          loading="eager"
          fetchPriority="high"
          decoding="async"
          className={`swy-v68__fallback ${webglReady && !reduceMotion ? "is-hidden" : ""}`}
        />

        {/* Real-time 2.5D Photoreal Depth & Optical Fluid Transition WebGL Canvas */}
        {!reduceMotion && !webglFailed ? (
          <canvas ref={canvasRef} className="swy-v68__canvas" aria-hidden="true" />
        ) : null}

        {/* Subtle atmospheric drifting sea-mist motes */}
        <div ref={dustRef} className="swy-v68__dust" aria-hidden="true" />

        {/* Sibling contrast scrim protecting typography across all scenes */}
        <div className="swy-v68__scrim" aria-hidden="true" />

        {/* Minimal top cinema framing bar: eyebrow on left + quiet direct skip to Collection on right */}
        <div ref={chromeTopRef} className="swy-v68__topbar">
          <span className="swy-v68__eyebrow">{copy.eyebrow}</span>
          <button
            type="button"
            onClick={scrollToArchive}
            className="swy-v68__skip"
          >
            <span>{copy.skipToCollection}</span>
            <svg
              width="10"
              height="10"
              viewBox="0 0 10 10"
              fill="none"
              aria-hidden="true"
              className="swy-v68__skip-icon"
            >
              <path
                d="M5 1.5V8.5M5 8.5L2 5.5M5 8.5L8 5.5"
                stroke="currentColor"
                strokeWidth="1.15"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        {/* Beat 0: Opening Underwater Crest (staggered film entrance) */}
        <div ref={openingRef} className="swy-v68__opening">
          <div className="swy-v68__logo swy-v68__intro-item swy-v68__intro-item--1">
            <img src={LOGO} alt="SWY — Scent With You" width={1047} height={510} />
          </div>
          <div className="swy-v68__opening-signature swy-v68__intro-item swy-v68__intro-item--2">
            <span>Scent With You.</span>
            <em>Tell Me Your Story.</em>
          </div>
        </div>

        {/* Beat 1: Breakthrough */}
        <div ref={cue0Ref} className="swy-v68__cue swy-v68__cue--1">
          <small data-stagger="0">
            {copy.cues[0].code} / {copy.cues[0].label}
          </small>
          <h2 aria-label={copy.cues[0].copy}>
            {punctuationClauses(copy.cues[0].copy).map((clause, idx) => (
              <span
                key={idx}
                data-stagger={idx + 1}
                className="swy-v68__clause"
                aria-hidden="true"
              >
                {clause}
              </span>
            ))}
          </h2>
        </div>

        {/* Beat 2: Arrival on Wet Black Sand */}
        <div ref={cue1Ref} className="swy-v68__cue swy-v68__cue--2">
          <small data-stagger="0">
            {copy.cues[1].code} / {copy.cues[1].label}
          </small>
          <h2 aria-label={copy.cues[1].copy}>
            {punctuationClauses(copy.cues[1].copy).map((clause, idx) => (
              <span
                key={idx}
                data-stagger={idx + 1}
                className="swy-v68__clause"
                aria-hidden="true"
              >
                {clause}
              </span>
            ))}
          </h2>
        </div>

        {/* Beat 3: Connection & Real SWY Flacon */}
        <div ref={cue2Ref} className="swy-v68__cue swy-v68__cue--3">
          <small data-stagger="0">
            {copy.cues[2].code} / {copy.cues[2].label}
          </small>
          <h2 aria-label={copy.cues[2].copy}>
            {punctuationClauses(copy.cues[2].copy).map((clause, idx) => (
              <span
                key={idx}
                data-stagger={idx + 1}
                className="swy-v68__clause"
                aria-hidden="true"
              >
                {clause}
              </span>
            ))}
          </h2>
          <p data-stagger="3.5" className="swy-v68__note">
            {copy.cues[2].note}
          </p>

          <div data-stagger="4" className="swy-v68__product-meta">
            <span className="swy-v68__product-title">The Last Snow</span>
            <span className="swy-v68__product-spec">{copy.productMeta}</span>
          </div>

          <div data-stagger="4.5" className="swy-v68__actions">
            <button
              type="button"
              onClick={scrollToArchive}
              className="swy-v68__btn swy-v68__btn--primary"
            >
              <span>{copy.ctaExplore}</span>
              <svg
                width="12"
                height="12"
                viewBox="0 0 12 12"
                fill="none"
                aria-hidden="true"
                className="swy-v68__btn-arrow"
              >
                <path
                  d="M2.5 6H9.5M9.5 6L6.5 3M9.5 6L6.5 9"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <LocalizedLink
              to={ROUTES.product("the-last-snow")}
              className="swy-v68__btn swy-v68__btn--ghost"
            >
              {copy.ctaBottle}
            </LocalizedLink>
          </div>
        </div>

        {/* Bottom Cinema Film Ruler: depth readout on left + quiet clickable 4-chapter index on right */}
        <div ref={hudRef} className="swy-v68__hud">
          <div className="swy-v68__meter">
            <span className="swy-v68__meter-track" aria-hidden="true">
              <span ref={meterFillRef} className="swy-v68__meter-fill" />
            </span>
            <span ref={meterLabelRef} className="swy-v68__meter-label">
              -2.4m · {copy.stageLabels[0]}
            </span>
          </div>

          <nav className="swy-v68__chapters" aria-label={copy.chapterAria}>
            {copy.stageLabels.map((label, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => jumpToChapter(idx)}
                aria-current={activeStage === idx ? "step" : undefined}
                aria-label={`${String(idx + 1).padStart(2, "0")} ${label}`}
                className={`swy-v68__chapter-btn ${activeStage === idx ? "is-active" : ""}`}
              >
                <span className="swy-v68__chapter-num">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <span className="swy-v68__chapter-tick" aria-hidden="true" />
              </button>
            ))}
          </nav>
        </div>

        <div ref={scrollHintRef} className="swy-v68__scroll" aria-hidden="true">
          <span>{copy.scrollHint}</span>
          <span className="swy-v68__scroll-line" />
        </div>
      </div>
    </section>
  );
}
