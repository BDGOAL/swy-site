import { useLayoutEffect } from "react";
import { Outlet, useLocation } from "react-router";
import { CollectionSearchProvider } from "../context/CollectionSearchContext";
import { DirectionProvider } from "../context/DirectionContext";
import { DriftShoreModalProvider } from "../context/DriftShoreModalContext";
import { LanguageProvider, useLanguage } from "../context/LanguageContext";
import { ThemeProvider } from "../context/ThemeContext";
import { useShopify } from "../context/ShopifyContext";
import { DriftShoreGame } from "./DriftShoreGame";
import { FilmGrainOverlay } from "./FilmGrainOverlay";
import { NavigationArchive } from "./NavigationArchive";
import { ShoppingCart } from "./ShoppingCart";
import { SiteSeo } from "./SiteSeo";

function RootContent() {
  const { isCartOpen, closeCart } = useShopify();
  const { locale } = useLanguage();
  const location = useLocation();

  /** Reset scroll on route changes only. Locale changes preserve scroll position. */
  useLayoutEffect(() => {
    if (location.hash) return;
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div
      // overflow-x-hidden computes overflow-y:auto and breaks sticky descendants (cinematic hero).
      className="min-h-screen w-full overflow-x-clip relative"
      style={{
        position: "relative",
        backgroundColor: "#0A0E14",
      }}
    >
      <a href="#main-content" className="swy-skip-link swy-ui">
        {locale === "en" ? "Skip to main content" : "跳至主要內容"}
      </a>

      <SiteSeo />
      <ShoppingCart isOpen={isCartOpen} onClose={closeCart} />
      <DriftShoreGame />

      {/* Global Film Grain Overlay */}
      <FilmGrainOverlay />

      {/* Global Navigation (includes Noir / Paper atmosphere switcher) */}
      <NavigationArchive />

      <main id="main-content" tabIndex={-1} className="outline-none">
        <Outlet />
      </main>
    </div>
  );
}

export function Root() {
  return (
    <DirectionProvider>
      <ThemeProvider>
        <CollectionSearchProvider>
          <LanguageProvider>
            <DriftShoreModalProvider>
              <RootContent />
            </DriftShoreModalProvider>
          </LanguageProvider>
        </CollectionSearchProvider>
      </ThemeProvider>
    </DirectionProvider>
  );
}
