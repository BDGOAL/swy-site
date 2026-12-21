/** Canonical storefront image shape (mapped from Shopify GraphQL). */
export type ProductImage = {
  url: string;
  alt?: string | null;
  width?: number | null;
  height?: number | null;
};

/** Raw Storefront `Image` / MediaImage.image field. */
export type ShopifyImageLike = {
  url?: string | null;
  altText?: string | null;
  width?: number | null;
  height?: number | null;
} | null | undefined;

export function asProductImage(raw: ShopifyImageLike): ProductImage | null {
  const url = typeof raw?.url === "string" ? raw.url.trim() : "";
  if (!url) return null;
  return {
    url,
    alt: raw?.altText ?? null,
    width: typeof raw?.width === "number" ? raw.width : null,
    height: typeof raw?.height === "number" ? raw.height : null,
  };
}

export function asProductImages(
  list: ShopifyImageLike[] | null | undefined
): ProductImage[] {
  if (!list?.length) return [];
  const out: ProductImage[] = [];
  for (const raw of list) {
    const img = asProductImage(raw);
    if (img) out.push(img);
  }
  return out;
}

export function cardImageAlt(
  productName: string,
  shopifyAlt?: string | null
): string {
  const a = shopifyAlt?.trim();
  return a || `SWY ${productName} perfume`;
}

export function pdpImageAlt(
  productName: string,
  shopifyAlt?: string | null
): string {
  const a = shopifyAlt?.trim();
  return a || `SWY ${productName} 100ml perfume bottle`;
}

/**
 * Official SWY Shopify CDN fallback photos (used ONLY when Storefront API
 * credentials are not configured in preview environments; live Shopify media
 * always takes precedence).
 */
const OFFICIAL_CDN_BY_NAME: Record<string, string[]> = {
  "the last snow": [
    "https://cdn.shopify.com/s/files/1/0268/0098/0048/files/TLS2.png?v=1774258760&width=960",
    "https://cdn.shopify.com/s/files/1/0268/0098/0048/files/TLS.png?v=1774258760&width=960",
  ],
  "the first rose": [
    "https://cdn.shopify.com/s/files/1/0268/0098/0048/files/IG-33.png?v=1780999543&width=960",
  ],
  "it means no worries": [
    "https://cdn.shopify.com/s/files/1/0268/0098/0048/files/IG-34.png?v=1780999656&width=960",
    "https://cdn.shopify.com/s/files/1/0268/0098/0048/files/IMNW2.png?v=1774258660&width=960",
  ],
  "the old library": [
    "https://cdn.shopify.com/s/files/1/0268/0098/0048/files/TOL2.png?v=1774258642&width=960",
  ],
  "the men's garage": [
    "https://cdn.shopify.com/s/files/1/0268/0098/0048/files/TMG.png?v=1774258601&width=960",
    "https://cdn.shopify.com/s/files/1/0268/0098/0048/files/TMG2.png?v=1774258600&width=960",
  ],
  "i'm rich": [
    "https://cdn.shopify.com/s/files/1/0268/0098/0048/files/IG-37.png?v=1780999730&width=960",
  ],
  "the morning after i quit": [
    "https://cdn.shopify.com/s/files/1/0268/0098/0048/files/TMAIQ3.png?v=1774258502&width=960",
  ],
  "the night was mine": [
    "https://cdn.shopify.com/s/files/1/0268/0098/0048/files/IG-38.png?v=1780999771&width=960",
  ],
};

function fallbackImagesFor(productName: string): ProductImage[] {
  const urls = OFFICIAL_CDN_BY_NAME[productName.trim().toLowerCase()] || [];
  return urls.map((url) => ({
    url,
    alt: pdpImageAlt(productName),
    width: 864,
    height: 1184,
  }));
}

/**
 * Collection / search / related card image:
 * featuredImage → official SWY CDN fallback → null
 */
export function resolveProductCardImage(opts: {
  featuredImage?: ProductImage | null;
  productName: string;
}): ProductImage | null {
  const pick = opts.featuredImage ?? fallbackImagesFor(opts.productName)[0] ?? null;
  if (!pick) return null;
  return { ...pick, alt: cardImageAlt(opts.productName, pick.alt) };
}

/**
 * PDP primary image:
 * featuredImage → first gallery → official SWY CDN fallback → null
 */
export function resolveFeaturedImage(opts: {
  featuredImage?: ProductImage | null;
  galleryImages?: ProductImage[];
  productName: string;
}): ProductImage | null {
  const pick =
    opts.featuredImage ??
    opts.galleryImages?.[0] ??
    fallbackImagesFor(opts.productName)[0] ??
    null;
  if (!pick) return null;
  return { ...pick, alt: pdpImageAlt(opts.productName, pick.alt) };
}

/**
 * PDP gallery in Shopify Admin order.
 * - Deduplicate by URL
 * - Prepend featuredImage only when it is not already present
 * - Falls back to official SWY CDN images only when Shopify list is empty
 */
export function resolveGalleryImages(opts: {
  featuredImage?: ProductImage | null;
  images?: ProductImage[];
  productName: string;
}): ProductImage[] {
  const seen = new Set<string>();
  const out: ProductImage[] = [];

  const push = (img: ProductImage | null | undefined) => {
    if (!img?.url || seen.has(img.url)) return;
    seen.add(img.url);
    out.push({ ...img, alt: pdpImageAlt(opts.productName, img.alt) });
  };

  const shopifyList = opts.images ?? [];
  const featured = opts.featuredImage;

  if (
    featured?.url &&
    !shopifyList.some((img) => img.url === featured.url)
  ) {
    push(featured);
  }
  for (const img of shopifyList) {
    push(img);
  }

  if (out.length === 0) {
    for (const img of fallbackImagesFor(opts.productName)) {
      push(img);
    }
  }

  return out;
}

/**
 * Hide a broken Shopify image without swapping src or loading a fallback.
 * visibility:hidden keeps wrapper aspect ratio; no retry / no loop.
 */
export function hideImageOnError(
  event: { currentTarget: HTMLImageElement }
): void {
  const image = event.currentTarget;
  if (image.dataset.imageFailed === "1") return;
  image.dataset.imageFailed = "1";
  image.style.visibility = "hidden";
}
