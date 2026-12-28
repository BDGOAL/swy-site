import { useEffect, useState, useRef, useMemo, type MouseEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, Menu, Search, ShoppingBag, X } from 'lucide-react';
import { useShopify } from '../context/ShopifyContext';
import { useCollectionSearch } from '../context/CollectionSearchContext';
import { useDriftShoreModal } from '../context/DriftShoreModalContext';
import { useLanguage } from '../context/LanguageContext';
import { siteCopy } from '../content/siteCopy';
import { ROUTES } from '../constants/routes';
import {
  filterCollectionItemsByQuery,
  getStaticSearchableItem,
  normalizeSearchQuery,
  SEARCH_NO_RESULT_FALLBACK_IDS,
  type SearchableCollectionItem,
} from '../utils/collectionSearch';
import { SECTION_IDS, toLandingHash } from '../constants/landingSectionIds';
import { LanguageSwitcher } from './LanguageSwitcher';
import { AtmosphereSwitcher } from './AtmosphereSwitcher';
import { CollectionLink } from './CollectionLink';
import { LocalizedLink } from './LocalizedLink';
import { hideImageOnError } from '../lib/productImages';

/**
 * Diagnostic: isolate which search overlay layer causes the long dark band.
 * Set exactly one to `true` at a time to A/B test (keep others false).
 * - Backdrop: full-screen dimmer behind the header stack (z-[78]).
 * - Panel bg: the search panel bar under the nav.
 * - Panel shadow: box-shadow on that panel.
 */
const DEBUG_DISABLE_SEARCH_BACKDROP = false;
const DEBUG_DISABLE_SEARCH_PANEL_BG = false;
const DEBUG_DISABLE_SEARCH_PANEL_SHADOW = false;

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function SearchResultRow({
  item,
  onPick,
}: {
  item: SearchableCollectionItem;
  onPick: () => void;
}) {
  const { t } = useLanguage();
  const teaser = item.elevatorPitch.trim() || item.storyIntro;
  return (
    <button
      type="button"
      onClick={onPick}
      className="flex w-full gap-3 border border-white/[0.09] bg-black/25 px-3 py-2.5 text-left transition hover:border-white/[0.16] hover:bg-black/38"
    >
      <div className="aspect-[864/1184] h-[4.25rem] w-auto shrink-0 overflow-hidden bg-black/30">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={item.imageAlt}
            className="h-full w-full object-cover object-center"
            loading="lazy"
            decoding="async"
            width={864}
            height={1184}
            onError={hideImageOnError}
          />
        ) : null}
      </div>
      <div className="min-w-0 flex-1">
        <p
          className="truncate text-[11px] text-[#F2F0ED]"
          style={{ fontFamily: 'var(--font-sans)' }}
        >
          {item.title}
        </p>
        <p
          className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-[#F2F0ED]/62"
          style={{ fontFamily: 'var(--font-sans)' }}
        >
          {teaser}
        </p>
        {item.scentFamily ? (
          <p
            className="mt-1 text-[9px] uppercase tracking-[0.18em] text-[#F2F0ED]/42"
            style={{ fontFamily: 'var(--font-sans)' }}
          >
            {item.scentFamily}
          </p>
        ) : null}
        <p
          className="mt-1.5 text-[9px] uppercase tracking-[0.22em] text-[#F2F0ED]/34"
          style={{ fontFamily: 'var(--font-sans)' }}
        >
          {t(siteCopy.search.viewStory)}
        </p>
      </div>
    </button>
  );
}

export function NavigationArchive() {
  const location = useLocation();
  const navigate = useNavigate();
  const { t, locale, localizePath } = useLanguage();
  const { openCart, cartCount, isCartOpen } = useShopify();
  const { openShoreModal } = useDriftShoreModal();
  const {
    items: searchItems,
    isOpen: searchOpen,
    query: searchQuery,
    openSearch,
    closeSearch,
    setQuery: setSearchQuery,
  } = useCollectionSearch();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [storyMenuOpen, setStoryMenuOpen] = useState(false);
  const storyMenuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  /** 0 = full brand presence (hero entry), 1 = quietest framing (immersed in collection) */
  const [navRecess, setNavRecess] = useState(0);
  /** 0 = hidden (hero), 1 = fully shown (post-hero) */
  const [navReveal, setNavReveal] = useState(1);
  /** True when the fixed top navbar currently sits over a warm Paper-capable band */
  const [overPaperBand, setOverPaperBand] = useState(false);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    setIsMobileMenuOpen(false);
    setStoryMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!storyMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (storyMenuRef.current && !storyMenuRef.current.contains(e.target as Node)) {
        setStoryMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStoryMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [storyMenuOpen]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onBp = () => {
      if (mq.matches) setIsMobileMenuOpen(false);
    };
    mq.addEventListener('change', onBp);
    return () => mq.removeEventListener('change', onBp);
  }, []);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isMobileMenuOpen]);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMobileMenuOpen]);

  useEffect(() => {
    const updateRecess = () => {
      const y = window.scrollY;
      const vh = window.innerHeight;
      const onHome = location.pathname === '/';
      const firstBand = document.getElementById(SECTION_IDS.archive);

      let recess = 0;

      if (onHome && firstBand) {
        const bandTop = firstBand.offsetTop;
        const stage2Start = 44;
        const collectionBlendStart = bandTop - vh * 0.56;
        const collectionDeep = bandTop - vh * 0.2;
        const revealStart = bandTop - vh * 0.22;
        const revealEnd = bandTop - vh * 0.04;

        if (y <= stage2Start) {
          recess = 0;
        } else if (y < collectionBlendStart) {
          recess = 0.66 * smoothstep(stage2Start, collectionBlendStart, y);
        } else {
          const t = smoothstep(collectionBlendStart, collectionDeep, y);
          recess = lerp(0.66, 1, t);
        }

        setNavReveal(smoothstep(revealStart, revealEnd, y));

        // Any scrolled post-Hero area on landing uses Bleached Silk navbar when Silk mode is active
        const probeY = 36;
        const driftRect = firstBand.getBoundingClientRect();
        setOverPaperBand(driftRect.top <= probeY);
      } else {
        const t = smoothstep(48, 420, y);
        recess = t * 0.62;
        setNavReveal(1);
        setOverPaperBand(true);
      }

      setNavRecess(recess);
    };

    const onScroll = () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(updateRecess);
    };

    updateRecess();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [location.pathname]);

  type NavItem = {
    label: string;
    to: string;
    landingSectionId?: string;
  };

  const navLinks = useMemo<NavItem[]>(
    () => [
      { label: t(siteCopy.nav.collection), to: ROUTES.collection },
      {
        label: t(siteCopy.nav.story),
        to: toLandingHash('brandDna'),
        landingSectionId: SECTION_IDS.brandDna,
      },
      {
        label: t(siteCopy.nav.about),
        to: toLandingHash('brandVision'),
        landingSectionId: SECTION_IDS.brandVision,
      },
      { label: t(siteCopy.nav.contact), to: ROUTES.contact },
    ],
    [t]
  );

  const onLandingSectionNav =
    (sectionId: string) => (e: MouseEvent<HTMLAnchorElement>) => {
      const onLanding = location.pathname === '/' || location.pathname === '/landing';
      if (!onLanding) return;
      e.preventDefault();
      navigate(localizePath(`/#${sectionId}`));
      window.requestAnimationFrame(() => {
        document.getElementById(sectionId)?.scrollIntoView({
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'start',
        });
      });
    };

  /** On landing routes, logo goes to canonical home top (locale preserved); other pages use normal Link navigation. */
  const onHomeLogoClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const onLanding = location.pathname === '/' || location.pathname === '/landing';
    if (!onLanding) return;
    e.preventDefault();
    navigate(localizePath(ROUTES.home), { replace: true });
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.scrollTo({
          top: 0,
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        });
      });
    });
  };

  const recess = isMobileMenuOpen ? Math.min(navRecess, 0.22) : navRecess;
  const reveal = isMobileMenuOpen ? 1 : navReveal;

  const navBgAlpha = lerp(0.72, 0.08, recess);
  const navBlurPx = lerp(7.5, 2.25, recess);
  const navPadY = lerp(0.5, 0.3, recess);
  const navIconDropShadow = 'drop-shadow(0 1px 3px rgba(0,0,0,0.55))';
  const edgeFeatherTopAlpha = lerp(0.026, 0.008, recess);
  const linkAlpha = lerp(0.64, 0.54, recess);
  const accentAlpha = lerp(0.82, 0.7, recess);
  const logoScale = lerp(1, 0.92, recess);

  const filteredSearchItems = useMemo(
    () => filterCollectionItemsByQuery(searchItems, searchQuery),
    [searchItems, searchQuery]
  );

  const recommendationItems = useMemo(() => {
    return SEARCH_NO_RESULT_FALLBACK_IDS.map((id) => {
      const fromLive = searchItems.find((i) => i.id === id);
      return fromLive ?? getStaticSearchableItem(id, locale);
    }).filter(Boolean) as SearchableCollectionItem[];
  }, [searchItems, locale]);

  const handleOpenShoreFromNav = () => {
    setStoryMenuOpen(false);
    setIsMobileMenuOpen(false);
    closeSearch();
    openShoreModal();
  };

  const toggleSearchPanel = () => {
    if (searchOpen) {
      closeSearch();
      return;
    }
    setIsMobileMenuOpen(false);
    if (location.pathname !== '/') {
      navigate(localizePath(toLandingHash('archive')));
      window.setTimeout(() => openSearch(), 450);
    } else {
      document.getElementById(SECTION_IDS.archive)?.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'start',
      });
      openSearch();
    }
  };

  const pickSearchResult = (id: string) => {
    navigate(localizePath(ROUTES.product(id)));
    closeSearch();
  };

  useEffect(() => {
    if (!searchOpen) return;
    const t = window.setTimeout(() => searchInputRef.current?.focus(), 50);
    return () => window.clearTimeout(t);
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSearch();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, closeSearch]);

  const searchHasQuery = normalizeSearchQuery(searchQuery).length > 0;

  return (
    <>
      {searchOpen ? (
        <button
          type="button"
          className={
            DEBUG_DISABLE_SEARCH_BACKDROP
              ? 'fixed inset-0 z-[78] cursor-default border-0 bg-transparent'
              : 'fixed inset-0 z-[78] cursor-default border-0 bg-black/35 backdrop-blur-[2px]'
          }
          aria-label={t(siteCopy.search.ariaClose)}
          onClick={closeSearch}
        />
      ) : null}

      <div
        className={`fixed top-0 left-0 right-0 z-[80] ${
          isMobileMenuOpen && !isCartOpen
            ? 'max-lg:pointer-events-none max-lg:invisible max-lg:opacity-0 max-lg:[transition:opacity_200ms_ease,visibility_0s_linear_200ms]'
            : !isCartOpen
              ? 'transition-[opacity,visibility] duration-200'
              : ''
        }`}
        style={
          isCartOpen
            ? {
                opacity: 0,
                visibility: "hidden",
                pointerEvents: "none",
                transition: "opacity 200ms ease, visibility 0s linear 200ms",
              }
            : undefined
        }
      >
      <div
        style={{
          opacity: reveal,
          transform: `translateY(${lerp(-18, 0, reveal)}px)`,
          pointerEvents: reveal < 0.05 ? 'none' : 'auto',
          transition: 'opacity 320ms ease, transform 360ms ease',
        }}
      >
      <nav
        className={`w-full overflow-visible transition-[background-color,color,border-color] duration-300 ${
          overPaperBand ? 'swy-nav-paper-surface' : ''
        }`}
        style={{
          backgroundColor: `rgba(10, 10, 10, ${Math.max(0.72, navBgAlpha)})`,
          backdropFilter: `saturate(1.03) blur(${Math.max(8, navBlurPx)}px)`,
          WebkitBackdropFilter: `saturate(1.03) blur(${Math.max(8, navBlurPx)}px)`,
          borderBottom: '1px solid rgba(248, 248, 249, 0.08)',
        }}
      >
        <div
          className="mx-auto max-w-[1920px] px-4 sm:px-8 lg:px-12"
          style={{ paddingTop: `${navPadY}rem`, paddingBottom: `${navPadY}rem` }}
        >
          <div className="flex items-center justify-between gap-3">
            <LocalizedLink
              to={ROUTES.home}
              onClick={onHomeLogoClick}
              className="pointer-events-auto flex origin-left shrink-0 items-center gap-2"
              style={{
                transform: `scale(${logoScale}) translateZ(0)`,
                backfaceVisibility: 'hidden',
              }}
            >
              <img
                src="https://cdn.shopify.com/s/files/1/0268/0098/0048/files/logo_thin.png?v=1776330250"
                alt="Scent With You"
                className="h-8 w-auto sm:h-10"
              />
            </LocalizedLink>

            <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:gap-3 lg:gap-5">
              <nav
                className="hidden min-w-0 items-center gap-x-5 lg:flex xl:gap-x-7"
                aria-label={t(siteCopy.nav.primaryAria)}
              >
                {navLinks.map((link) =>
                  link.to === ROUTES.collection ? (
                    <CollectionLink
                      key={`${link.to}-${link.label}`}
                      className="whitespace-nowrap text-[11px] uppercase tracking-[0.22em] transition hover:text-[#F4EFE8]"
                      style={{
                        fontFamily: 'var(--font-sans)',
                        color: `rgba(244, 239, 232, ${Math.max(0.74, linkAlpha)})`,
                      }}
                    >
                      {link.label}
                    </CollectionLink>
                  ) : link.landingSectionId === SECTION_IDS.brandDna ? (
                    <div
                      key={`${link.to}-${link.label}`}
                      ref={storyMenuRef}
                      className="relative"
                      onMouseEnter={() => setStoryMenuOpen(true)}
                      onMouseLeave={() => setStoryMenuOpen(false)}
                    >
                      <button
                        type="button"
                        onClick={() => setStoryMenuOpen((prev) => !prev)}
                        aria-expanded={storyMenuOpen}
                        aria-haspopup="menu"
                        className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap text-[11px] uppercase tracking-[0.22em] transition hover:text-[#F4EFE8]"
                        style={{
                          fontFamily: 'var(--font-sans)',
                          color: `rgba(244, 239, 232, ${Math.max(0.74, linkAlpha)})`,
                        }}
                      >
                        <span>{link.label}</span>
                        <ChevronDown
                          size={12}
                          strokeWidth={1.6}
                          className={`opacity-65 transition-transform duration-200 ${
                            storyMenuOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      <AnimatePresence>
                        {storyMenuOpen ? (
                          <motion.div
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 4 }}
                            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                            className="absolute left-1/2 top-full z-[95] -translate-x-1/2 pt-3"
                            role="menu"
                            aria-label={locale === 'en' ? 'Story menu' : '故事選單'}
                          >
                            <div className="swy-story-dropdown min-w-[208px] border border-white/14 bg-[#0A0A0A]/96 p-1.5 shadow-[0_18px_42px_rgba(0,0,0,0.58)] backdrop-blur-md">
                              <LocalizedLink
                                to={link.to}
                                role="menuitem"
                                onClick={(e) => {
                                  setStoryMenuOpen(false);
                                  onLandingSectionNav(SECTION_IDS.brandDna)(e);
                                }}
                                className="swy-story-dropdown-item flex w-full flex-col gap-0.5 px-3.5 py-2.5 text-left transition-colors hover:bg-white/[0.06]"
                              >
                                <span
                                  className="text-[11px] uppercase tracking-[0.2em] text-[#F2F0ED]"
                                  style={{ fontFamily: 'var(--font-sans)' }}
                                >
                                  {locale === 'en' ? 'Brand Story' : '品牌故事'}
                                </span>
                                <span
                                  className="swy-story-dropdown-sub text-[10px] tracking-[0.06em] text-[#F2F0ED]/50"
                                  style={{ fontFamily: 'var(--font-sans)' }}
                                >
                                  {locale === 'en' ? 'Memory, film & scent' : '氣味、記憶與光影'}
                                </span>
                              </LocalizedLink>

                              <div
                                className="swy-story-dropdown-divider my-1 h-px bg-white/10"
                                aria-hidden="true"
                              />

                              <button
                                type="button"
                                role="menuitem"
                                onClick={handleOpenShoreFromNav}
                                className="swy-story-dropdown-item flex w-full cursor-pointer flex-col gap-0.5 px-3.5 py-2.5 text-left transition-colors hover:bg-white/[0.06]"
                              >
                                <span
                                  className="text-[11px] uppercase tracking-[0.2em] text-[#F2F0ED]"
                                  style={{ fontFamily: 'var(--font-sans)' }}
                                >
                                  {locale === 'en' ? 'Pick a Drift Bottle' : '拾起漂流瓶'}
                                </span>
                                <span
                                  className="swy-story-dropdown-sub text-[10px] tracking-[0.06em] text-[#F2F0ED]/50"
                                  style={{ fontFamily: 'var(--font-sans)' }}
                                >
                                  {locale === 'en' ? 'Unseal a parchment letter' : '潮退之後 · 展讀瓶中信箋'}
                                </span>
                              </button>
                            </div>
                          </motion.div>
                        ) : null}
                      </AnimatePresence>
                    </div>
                  ) : (
                    <LocalizedLink
                      key={`${link.to}-${link.label}`}
                      to={link.to}
                      onClick={
                        link.landingSectionId
                          ? onLandingSectionNav(link.landingSectionId)
                          : undefined
                      }
                      className="whitespace-nowrap text-[11px] uppercase tracking-[0.22em] transition hover:text-[#F4EFE8]"
                      style={{
                        fontFamily: 'var(--font-sans)',
                        color: `rgba(244, 239, 232, ${Math.max(0.74, linkAlpha)})`,
                      }}
                    >
                      {link.label}
                    </LocalizedLink>
                  )
                )}
              </nav>

              <div
                className="flex items-center gap-1.5 sm:gap-2 lg:border-l lg:border-white/[0.1] lg:pl-3 xl:pl-4"
                aria-label={t(siteCopy.nav.utilitiesAria)}
              >
                <div className="hidden md:inline-flex">
                  <AtmosphereSwitcher className="[filter:drop-shadow(0_1px_3px_rgba(0,0,0,0.45))]" />
                </div>
                <LanguageSwitcher className="[filter:drop-shadow(0_1px_3px_rgba(0,0,0,0.45))]" />
                <button
                  type="button"
                  onClick={toggleSearchPanel}
                  className="pointer-events-auto inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border border-white/15 p-2 text-[#F2F0ED]/75 transition hover:text-[#F2F0ED] lg:min-h-0 lg:min-w-0"
                  style={{
                    color: `rgba(242, 240, 237, ${accentAlpha})`,
                    filter: navIconDropShadow,
                  }}
                  aria-expanded={searchOpen}
                  aria-label={searchOpen ? t(siteCopy.search.ariaClose) : t(siteCopy.search.ariaOpen)}
                >
                  {searchOpen ? <X size={15} strokeWidth={1.5} /> : <Search size={15} strokeWidth={1.5} />}
                </button>
                <button
                  type="button"
                  onClick={openCart}
                  className="pointer-events-auto hidden items-center gap-2 border px-3 py-2 text-[10px] uppercase tracking-[0.18em] transition hover:text-[#F2F0ED] lg:inline-flex"
                  style={{
                    fontFamily: 'var(--font-sans)',
                    color: `rgba(242, 240, 237, ${accentAlpha})`,
                    borderColor: `rgba(255, 255, 255, ${lerp(0.15, 0.1, recess)})`,
                    filter: navIconDropShadow,
                  }}
                  aria-label={t(siteCopy.nav.cart)}
                >
                  <ShoppingBag size={14} />
                  {cartCount > 0 ? `${cartCount}` : t(siteCopy.nav.cart)}
                </button>
                <button
                  type="button"
                  onClick={openCart}
                  className="pointer-events-auto inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border p-2 lg:hidden"
                  style={{
                    color: `rgba(242, 240, 237, ${accentAlpha})`,
                    borderColor: `rgba(255, 255, 255, ${lerp(0.15, 0.1, recess)})`,
                    filter: navIconDropShadow,
                  }}
                  aria-label={t(siteCopy.nav.cart)}
                >
                  <ShoppingBag size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen((prev) => !prev)}
                  className="pointer-events-auto inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border p-2 lg:hidden"
                  style={{
                    color: `rgba(242, 240, 237, ${accentAlpha})`,
                    borderColor: `rgba(255, 255, 255, ${lerp(0.15, 0.1, recess)})`,
                    filter: navIconDropShadow,
                  }}
                  aria-expanded={isMobileMenuOpen}
                  aria-label={isMobileMenuOpen ? t(siteCopy.nav.menuClose) : t(siteCopy.nav.menuToggle)}
                >
                  {isMobileMenuOpen ? <X size={15} /> : <Menu size={15} />}
                </button>
              </div>
            </div>
          </div>
          </div>
      {/*
      <div
        className="pointer-events-none h-1 sm:h-1.5"
        style={{
          marginTop: "-0.02rem",
          background: `linear-gradient(to bottom, rgba(242, 240, 237, ${edgeFeatherTopAlpha}) 0%, rgba(10, 10, 10, 0.012) 36%, transparent 78%)`,
        }}
        aria-hidden
      />
      */}
    </nav>
  </div>

      {searchOpen ? (
        <div
          className={`w-full border-t border-white/[0.07] backdrop-blur-md ${
            DEBUG_DISABLE_SEARCH_PANEL_BG ? 'bg-transparent' : 'bg-[rgba(10,12,17,0.72)]'
          } ${DEBUG_DISABLE_SEARCH_PANEL_SHADOW ? '' : 'shadow-[0_3px_12px_-2px_rgba(0,0,0,0.32)]'}`}
          onMouseDown={(e) => e.stopPropagation()}
          role="search"
        >
          <div className="mx-auto max-w-[1920px] px-4 pb-4 pt-3 sm:px-8 lg:px-12">
            <div className="flex w-full items-stretch gap-2 sm:gap-3">
              <label htmlFor="header-scent-search" className="sr-only">
                {t(siteCopy.search.ariaOpen)}
              </label>
              <input
                ref={searchInputRef}
                id="header-scent-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(siteCopy.search.placeholder)}
                autoComplete="off"
                className="min-h-[48px] min-w-0 flex-1 rounded-sm border border-white/[0.12] bg-black/40 px-4 py-3 text-sm text-[#F2F0ED] outline-none transition placeholder:text-[#F2F0ED]/32 focus:border-white/[0.2] focus:bg-black/48"
                style={{ fontFamily: 'var(--font-sans)' }}
              />
              <button
                type="button"
                onClick={closeSearch}
                className="inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-sm border border-white/[0.12] text-[#F2F0ED]/55 transition hover:border-white/[0.18] hover:text-[#F2F0ED]/85 sm:min-w-0 sm:px-3"
                aria-label={t(siteCopy.search.ariaClose)}
              >
                <X size={18} strokeWidth={1.5} />
              </button>
            </div>

            <div className="mt-3 max-h-[min(58vh,440px)] overflow-y-auto overscroll-contain pr-0.5">
              {!searchHasQuery ? (
                <p
                  className="px-0.5 py-3 text-[11px] leading-relaxed text-[#F2F0ED]/45"
                  style={{ fontFamily: 'var(--font-sans)' }}
                >
                  {t(siteCopy.search.hintEmpty)}
                </p>
              ) : filteredSearchItems.length > 0 ? (
                <ul className="flex flex-col gap-2">
                  {filteredSearchItems.map((item) => (
                    <li key={item.id}>
                      <SearchResultRow
                        item={item}
                        onPick={() => pickSearchResult(item.id)}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="space-y-4">
                  <p
                    className="text-[12px] leading-relaxed text-[#F2F0ED]/68"
                    style={{ fontFamily: 'var(--font-sans)' }}
                  >
                    {t(siteCopy.search.noMatch)}
                  </p>
                  <p
                    className="text-[10px] uppercase tracking-[0.2em] text-[#F2F0ED]/38"
                    style={{ fontFamily: 'var(--font-sans)' }}
                  >
                    {t(siteCopy.search.suggested)}
                  </p>
                  <ul className="flex flex-col gap-2">
                    {recommendationItems.map((item) => (
                      <li key={`rec-${item.id}`}>
                        <SearchResultRow
                          item={item}
                          onPick={() => pickSearchResult(item.id)}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
      </div>

      <AnimatePresence>
        {isMobileMenuOpen ? (
          <>
            <motion.div
              key="mobile-menu-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileMenuOpen(false)}
              className="fixed inset-0 z-[102] bg-black/80 lg:hidden"
              style={{ backdropFilter: 'blur(8px)' }}
              aria-hidden
            />

            <motion.div
              key="mobile-menu-panel"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="mobile-menu-drawer-title"
              className="fixed right-0 top-0 z-[105] flex h-[100dvh] w-full max-w-md flex-col bg-[#0A0A0A] shadow-[0_0_80px_rgba(0,0,0,0.65)] lg:hidden"
              style={{
                border: '0.5px solid rgba(242,240,237,0.15)',
                paddingTop: 'env(safe-area-inset-top, 0px)',
                paddingBottom: 'env(safe-area-inset-bottom, 0px)',
              }}
            >
              <div
                className="flex items-center justify-between gap-3 px-6 py-5"
                style={{
                  borderBottom: '0.5px solid rgba(242,240,237,0.15)',
                }}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Menu size={18} color="#F2F0ED" opacity={0.6} aria-hidden />
                  <h2
                    id="mobile-menu-drawer-title"
                    className="truncate text-sm tracking-[0.3em] uppercase"
                    style={{
                      fontFamily: 'var(--font-sans)',
                      color: '#F2F0ED',
                    }}
                  >
                    {t(siteCopy.nav.menuDrawerTitle)}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-2 border border-white/25 px-4 py-2.5 text-[10px] uppercase tracking-[0.22em] text-[#F2F0ED]/90 transition hover:border-white/40 hover:bg-white/[0.06]"
                  style={{ fontFamily: 'var(--font-sans)' }}
                  aria-label={t(siteCopy.nav.menuClose)}
                >
                  <X size={16} strokeWidth={1.75} className="opacity-80" aria-hidden />
                  {t(siteCopy.product.cartDrawerClose)}
                </button>
              </div>

              <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-8">
                <nav className="flex flex-col gap-5" aria-label={t(siteCopy.nav.primaryAria)}>
                  {navLinks.map((link) =>
                    link.to === ROUTES.collection ? (
                      <CollectionLink
                        key={link.label}
                        onClick={() => setIsMobileMenuOpen(false)}
                        className="block text-base uppercase tracking-[0.2em] text-[#F2F0ED]/80 transition hover:text-[#F2F0ED]"
                        style={{ fontFamily: 'var(--font-sans)' }}
                      >
                        {link.label}
                      </CollectionLink>
                    ) : link.landingSectionId === SECTION_IDS.brandDna ? (
                      <div key={link.label} className="flex flex-col gap-3">
                        <LocalizedLink
                          to={link.to}
                          onClick={(e) => {
                            setIsMobileMenuOpen(false);
                            onLandingSectionNav(SECTION_IDS.brandDna)(e);
                          }}
                          className="block text-base uppercase tracking-[0.2em] text-[#F2F0ED]/80 transition hover:text-[#F2F0ED]"
                          style={{ fontFamily: 'var(--font-sans)' }}
                        >
                          {link.label}
                        </LocalizedLink>

                        <div className="ml-1 flex flex-col gap-2.5 border-l border-white/15 pl-4">
                          <LocalizedLink
                            to={link.to}
                            onClick={(e) => {
                              setIsMobileMenuOpen(false);
                              onLandingSectionNav(SECTION_IDS.brandDna)(e);
                            }}
                            className="inline-flex min-h-[40px] items-center text-[13px] tracking-[0.16em] text-[#F2F0ED]/65 transition hover:text-[#F2F0ED]"
                            style={{ fontFamily: 'var(--font-sans)' }}
                          >
                            {locale === 'en' ? 'Brand Story' : '品牌故事'}
                          </LocalizedLink>

                          <button
                            type="button"
                            onClick={handleOpenShoreFromNav}
                            className="swy-tap-clean inline-flex min-h-[48px] w-full cursor-pointer flex-col items-start justify-center text-left transition-[color,transform] duration-150 ease-out hover:text-[#F2F0ED] active:scale-[0.98]"
                            style={{ fontFamily: 'var(--font-sans)' }}
                          >
                            <span className="text-[13px] tracking-[0.16em] text-[#F2F0ED]/90">
                              {locale === 'en' ? 'Pick a Drift Bottle' : '拾起漂流瓶'}
                            </span>
                            <span className="mt-0.5 text-[11px] tracking-[0.06em] text-[#F2F0ED]/45">
                              {locale === 'en' ? 'The Shore · Open a chapter' : '潮退之後 · 展讀瓶中物語'}
                            </span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <LocalizedLink
                        key={link.label}
                        to={link.to}
                        onClick={(e) => {
                          setIsMobileMenuOpen(false);
                          if (link.landingSectionId) {
                            onLandingSectionNav(link.landingSectionId)(e);
                          }
                        }}
                        className="block text-base uppercase tracking-[0.2em] text-[#F2F0ED]/80 transition hover:text-[#F2F0ED]"
                        style={{ fontFamily: 'var(--font-sans)' }}
                      >
                        {link.label}
                      </LocalizedLink>
                    )
                  )}
                </nav>

                <div className="mt-10 border-t border-white/12 pt-6">
                  <p className="mb-3 text-[10px] uppercase tracking-[0.24em] text-[#F2F0ED]/56 swy-ui">
                    {locale === 'en' ? 'Reading Atmosphere' : '瀏覽氛圍'}
                  </p>
                  <AtmosphereSwitcher />
                </div>
              </div>
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>
    </>
  );
}
