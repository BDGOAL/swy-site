import { useSwyDirection } from "../context/DirectionContext";
import { useLanguage } from "../context/LanguageContext";

/**
 * Quiet monochrome Noir / Silk switcher aligned with SWY Brand Guideline 2026
 * (#0A0A0A Noir vs #F8F8F9 Bleached Silk). Matches LanguageSwitcher's exact
 * subtle proportions with zero ornamental chrome.
 */
export function AtmosphereSwitcher({ className = "" }: { className?: string }) {
  const { direction, setDirection } = useSwyDirection();
  const { locale } = useLanguage();
  const isEn = locale === "en";

  const segmentBase =
    "inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-full px-2.5 transition-colors duration-200 focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-white/60 lg:min-h-0 lg:py-1";

  return (
    <div
      role="group"
      aria-label={isEn ? "Monochrome theme" : "黑白視覺模式"}
      className={`inline-flex shrink-0 items-center rounded-full border border-white/[0.12] bg-black/45 p-[2px] ${className}`}
    >
      <button
        type="button"
        onClick={() => setDirection("obsidian")}
        aria-pressed={direction === "obsidian"}
        className={`${segmentBase} text-[9.5px] tracking-[0.14em] ${
          isEn ? "uppercase" : ""
        } ${
          direction === "obsidian"
            ? "bg-[#F2F0ED]/[0.15] text-[#F2F0ED]"
            : "text-[#F2F0ED]/45 hover:text-[#F2F0ED]/75"
        }`}
        style={{ fontFamily: "var(--font-sans)" }}
      >
        {isEn ? "Noir" : "墨黑"}
      </button>

      <button
        type="button"
        onClick={() => setDirection("paper")}
        aria-pressed={direction === "paper"}
        className={`${segmentBase} text-[9.5px] tracking-[0.14em] ${
          isEn ? "uppercase" : ""
        } ${
          direction === "paper"
            ? "bg-[#F2F0ED]/[0.15] text-[#F2F0ED]"
            : "text-[#F2F0ED]/45 hover:text-[#F2F0ED]/75"
        }`}
        style={{ fontFamily: "var(--font-sans)" }}
      >
        {isEn ? "Silk" : "絲白"}
      </button>
    </div>
  );
}
