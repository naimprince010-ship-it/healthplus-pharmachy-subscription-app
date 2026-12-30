import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { isMatchingCanonicalProduct, preferredProductSlug } from "@/lib/product-canonical";
import { getCachedProductBySlug } from "./get-product-by-slug";
import { isMedicineShopEnabled } from "@/lib/site-features";
import { getStorefrontImageUrl } from "@/lib/image-url";
import { resolveCategoryIconKey } from "@/lib/category-icon-key";
import { serializeJsonLd } from "@/lib/serialize-json-ld";
import { getEffectivePrices } from "@/lib/pricing";
import { CircleCheck, Droplets, Layers } from "lucide-react";
import { localizePack, productPageCopy } from "@/lib/product-page";
import { parseKeyFeatureLine } from "@/lib/product-detail-display";
import { ProductSections } from "@/components/product-detail/ProductSections";
import { getBasicSettings } from "@/lib/settings-server";
import { ProductImagePanel } from "@/components/product-detail/ProductImagePanel";
import { ProductPurchasePanel } from "@/components/product-detail/ProductPurchasePanel";
import { WhatsAppOrderLink } from "@/components/WhatsAppOrderLink";
import { ProductMobileHeader } from "@/components/product-detail/ProductMobileHeader";
import { FrequentlyBoughtTogether } from "@/components/product-detail/FrequentlyBoughtTogether";
import { RecentlyViewed } from "@/components/product-detail/RecentlyViewed";
import { ProductReviews } from "@/components/ProductReviews";
import { ProductRecommendationSections } from "./ProductRecommendationSections";
import { ProductViewTracker } from "@/components/product-detail/ProductViewTracker";

export const runtime = "nodejs";
export const revalidate = 300;
type Props = { params: Promise<{ slug: string }> };
const SITE = "https://halalzi.com";
const money = (n: number) =>
  `৳${Number.isInteger(n) ? n : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}`;

function summary(p: {
  name: string;
  brandName: string | null;
  sellingPrice: number;
  description: string | null;
}) {
  const base =
    `${p.name}${p.brandName ? ` — ${p.brandName}` : ""}, দাম ${money(p.sellingPrice)}। ${p.description || "Halalzi-তে অরিজিনাল পণ্যের দাম, বিস্তারিত ও সহজ অর্ডারের তথ্য দেখুন।"}`
      .replace(/\s+/g, " ")
      .trim();
  if (base.length > 160) return `${base.slice(0, 157).trimEnd()}…`;
  return base.length >= 150
    ? base
    : `${base} Halalzi থেকে অনলাইনে অর্ডার করুন।`.slice(0, 160);
}

async function getCanonicalProductUrl(product: NonNullable<Awaited<ReturnType<typeof getCachedProductBySlug>>>) {
  const preferred = preferredProductSlug(product);
  const target = preferred === product.slug ? null : await getCachedProductBySlug(preferred).catch(() => null);
  const slug = target?.isActive && !target.deletedAt && isMatchingCanonicalProduct(product, target)
    ? preferred
    : product.slug;
  return `${SITE}/products/${slug}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = await getCachedProductBySlug(slug).catch(() => null);
  if (!p || !p.isActive || p.deletedAt)
    return { robots: { index: false, follow: false } };
  const { pilot, useReviewedMeta, description: intro } = productPageCopy(p);
  const title =
    pilot?.searchTitle ||
    p.seoTitle?.trim() ||
    (pilot ? `${p.name} | Halalzi` : `${p.name} — দাম ও বিস্তারিত | Halalzi`);
  const savedMeta = p.seoDescription?.trim();
  const oldMeta =
    p.name + " এর দাম ও স্টকের তথ্য দেখুন। Halalzi থেকে অনলাইনে অর্ডার করুন।";
  const description =
    pilot?.searchDescription ||
    (useReviewedMeta &&
      (!savedMeta || savedMeta === oldMeta) &&
      p.name + "। " + intro) ||
    savedMeta ||
    (pilot ? `${pilot.description} Halalzi-তে দাম ও স্টক দেখুন।` : summary(p));
  const canonical = await getCanonicalProductUrl(p);
  const image = getStorefrontImageUrl(p.imageUrl);
  const absoluteImage = image
    ? image.startsWith("http")
      ? image
      : `${SITE}${image.startsWith("/") ? "" : "/"}${image}`
    : undefined;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      type: "website",
      siteName: "Halalzi",
      ...(absoluteImage ? { images: [{ url: absoluteImage }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(absoluteImage ? { images: [absoluteImage] } : {}),
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const p = await getCachedProductBySlug(slug).catch(() => null);
  if (!p || !p.isActive || p.deletedAt) notFound();
  if (
    !isMedicineShopEnabled() &&
    (p.type === "MEDICINE" || p.category.isMedicineCategory)
  )
    redirect("/products");

  const image = getStorefrontImageUrl(p.imageUrl);
  const prices = getEffectivePrices({
    sellingPrice: p.sellingPrice,
    mrp: p.mrp,
    discountPercentage: p.discountPercentage,
    flashSalePrice: p.flashSalePrice,
    flashSaleStart: p.flashSaleStart,
    flashSaleEnd: p.flashSaleEnd,
    isFlashSale: p.isFlashSale,
    campaignPrice: p.campaignPrice,
    campaignStart: p.campaignStart,
    campaignEnd: p.campaignEnd,
  });
  const [cartSettings, basic, co, reviewStats] = await Promise.all([
    prisma.cartPageSettings
      .findFirst({ select: { freeDeliveryThreshold: true } })
      .catch(() => null),
    getBasicSettings(),
    prisma.productCooccurrence
      .findMany({
        where: {
          anchorProductId: p.id,
          relatedProduct: {
            type: "GENERAL",
            isActive: true,
            deletedAt: null,
            stockQuantity: { gt: 0 },
            medicine: { is: null },
            category: { isMedicineCategory: false },
          },
        },
        orderBy: { coOrderCount: "desc" },
        take: 2,
        select: {
          relatedProduct: {
            select: {
              id: true,
              name: true,
              slug: true,
              sellingPrice: true,
              mrp: true,
              discountPercentage: true,
              flashSalePrice: true,
              flashSaleStart: true,
              flashSaleEnd: true,
              isFlashSale: true,
              campaignPrice: true,
              campaignStart: true,
              campaignEnd: true,
              imageUrl: true,
              category: { select: { name: true } },
            },
          },
        },
      })
      .catch(() => []),
    prisma.review
      .aggregate({
        where: { productId: p.id, isApproved: true },
        _avg: { rating: true },
        _count: { rating: true },
      })
      .catch(() => null),
  ]);
  const variants = p.variants.map((v) => ({
    ...v,
    sizeLabel: v.sizeLabel ? localizePack(v.sizeLabel) : null,
    mrp: v.mrp == null ? null : Number(v.mrp),
    sellingPrice: Number(v.sellingPrice),
    discountPercentage:
      v.discountPercentage == null ? null : Number(v.discountPercentage),
    unitLabel: v.unitLabel || `/${v.variantName}`,
  }));
  const canonical = `${SITE}/products/${p.slug}`;
  const canonicalSearchUrl = await getCanonicalProductUrl(p);
  const aggregate =
    reviewStats && reviewStats._count.rating > 0
      ? {
          "@type": "AggregateRating",
          ratingValue: Number(reviewStats._avg.rating || 0).toFixed(1),
          reviewCount: reviewStats._count.rating,
        }
      : undefined;
  const brandName = p.brandName || p.manufacturer?.name;
  const {
    pilot,
    description: productDescription,
    intro,
    highlights,
    reviewed,
    ingredients,
    brand,
    title,
    label,
    size,
  } = productPageCopy(p);
  const verifiedGtin = variants.length === 0 ? pilot?.gtin13 : undefined;
  const absoluteImage = image
    ? image.startsWith("http")
      ? image
      : `${SITE}${image.startsWith("/") ? "" : "/"}${image}`
    : undefined;
  const productLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    ...(absoluteImage ? { image: [absoluteImage] } : {}),
    description: productDescription || `${p.name} — Halalzi-তে দাম ও বিস্তারিত।`,
    ...(brandName ? { brand: { "@type": "Brand", name: brandName } } : {}),
    sku: p.supplierSku || p.id,
    ...(verifiedGtin ? { gtin13: verifiedGtin } : {}),
    offers: {
      "@type": "Offer",
      price: prices.price,
      priceCurrency: "BDT",
      availability:
        p.stockQuantity > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      url: canonical,
    },
    url: canonicalSearchUrl,
    ...(aggregate ? { aggregateRating: aggregate } : {}),
  };
  const crumbs = [
    { name: "হোম", url: SITE },
    { name: p.category.name, url: `${SITE}/category/${p.category.slug}` },
    { name: p.name, url: canonical },
  ];
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((b, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: b.name,
      item: b.url,
    })),
  };
  const info = [
    ["ব্র্যান্ড", p.brandName],
    ["ক্যাটাগরি", p.category.name],
    ["সাইজ", size || p.sizeLabel?.trim() || pilot?.size],
    ["বারকোড", verifiedGtin],
    ["ভেরিয়েন্ট", p.variantLabel],
    ["প্রস্তুতকারক", p.manufacturer?.name],
  ].filter((r): r is [string, string] => Boolean(r[1]));
  const sections = [];
  if (productDescription && !intro) {
    sections.push({
      label: "বিবরণ",
      content: (
        <p className="max-w-prose whitespace-pre-line">{productDescription}</p>
      ),
    });
  }
  if (highlights.length) {
    sections.push({
      label: "মূল বৈশিষ্ট্য",
      content: (
        <ul className="grid gap-4 sm:grid-cols-2 sm:gap-6">
          {highlights.map((line, i) => {
            const feature = parseKeyFeatureLine(line);
            const Icon =
              reviewed && i < 2 ? (i === 0 ? Layers : Droplets) : CircleCheck;
            return (
              <li key={i} className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#edf7f5] text-purchase">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div className="self-center">
                  <p className="font-semibold text-store-ink">
                    {feature.title}
                  </p>
                  {feature.detail && (
                    <p className="text-sm sm:text-base">{feature.detail}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ),
    });
  }
  if (ingredients)
    sections.push({
      label: "উপাদান",
      content: <p className="max-w-prose whitespace-pre-line">{ingredients}</p>,
    });
  if (reviewed?.usage)
    sections.push({
      label: "ব্যবহারবিধি",
      content: <p className="max-w-prose">{reviewed.usage}</p>,
    });
  const source = reviewed?.source || pilot?.source;
  sections.push({
    label: "পণ্যের তথ্য",
    content: (
      <>
        <dl className="max-w-2xl divide-y divide-store-line">
          {info.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2 first:pt-0">
              <dt>{k}</dt>
              <dd className="text-right font-semibold text-store-ink">{v}</dd>
            </div>
          ))}
        </dl>
        {p.specSummary?.trim() &&
          p.specSummary.trim() !==
            "পণ্যের নাম — " + p.name + "\nপ্যাক — " + size && (
            <p className="mt-3 whitespace-pre-line">{p.specSummary}</p>
          )}
        {pilot?.verifiedDetails && (
          <p className="mt-3 max-w-prose">{pilot.verifiedDetails}</p>
        )}
        {source && (
          <a
            className="mr-4 inline-flex min-h-11 items-center text-purchase underline"
            href={source}
          >
            ব্র্যান্ডের পণ্যের তথ্য দেখুন
          </a>
        )}
        {reviewed && (
          <a
            className="inline-flex min-h-11 items-center text-purchase underline"
            href={reviewed.usageSource}
          >
            ব্র্যান্ডের ব্যবহারবিধি
          </a>
        )}
      </>
    ),
  });
  const wa = (
    process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim() || basic.storePhone || ""
  ).replace(/\D/g, "");
  const message = encodeURIComponent(p.name + "\n" + canonical);
  const related = co.map(({ relatedProduct }) => {
    const relatedPrices = getEffectivePrices({
      sellingPrice: Number(relatedProduct.sellingPrice),
      mrp: relatedProduct.mrp == null ? null : Number(relatedProduct.mrp),
      discountPercentage:
        relatedProduct.discountPercentage == null
          ? null
          : Number(relatedProduct.discountPercentage),
      flashSalePrice:
        relatedProduct.flashSalePrice == null
          ? null
          : Number(relatedProduct.flashSalePrice),
      flashSaleStart: relatedProduct.flashSaleStart,
      flashSaleEnd: relatedProduct.flashSaleEnd,
      isFlashSale: relatedProduct.isFlashSale,
      campaignPrice:
        relatedProduct.campaignPrice == null
          ? null
          : Number(relatedProduct.campaignPrice),
      campaignStart: relatedProduct.campaignStart,
      campaignEnd: relatedProduct.campaignEnd,
    });

    return {
      id: relatedProduct.id,
      name: relatedProduct.name,
      slug: relatedProduct.slug,
      price: relatedPrices.price,
      imageUrl: getStorefrontImageUrl(relatedProduct.imageUrl),
      category: relatedProduct.category.name,
    };
  });

  return (
    <>
      <ProductViewTracker
        id={p.id}
        name={p.name}
        price={prices.price}
        category={p.category.name}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(productLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }}
      />
      <ProductMobileHeader
        category={p.category.name}
        name={p.name}
        url={canonical}
      />
      <div className="bg-white pb-6 text-[#142d30] lg:pb-16">
        <div className="mx-auto max-w-[1200px] px-4 py-4 sm:px-6 lg:py-6">
          <nav
            aria-label="Breadcrumb"
            className="mb-5 hidden text-sm text-slate-600 lg:block"
          >
            <ol className="flex min-w-0 items-center gap-2">
              <li>
                <Link href="/">হোম</Link>
              </li>
              <li aria-hidden>›</li>
              <li>
                <Link href={`/category/${p.category.slug}`}>
                  {p.category.name}
                </Link>
              </li>
              <li aria-hidden>›</li>
              <li className="truncate text-slate-900">{p.name}</li>
            </ol>
          </nav>
          <div className="grid gap-4 md:grid-cols-[0.91fr_1.09fr] md:gap-7 lg:gap-12">
            <div className="min-w-0 md:max-h-[520px]">
              <ProductImagePanel
                key={p.id}
                padded={Boolean(reviewed)}
                name={p.name}
                imageUrl={image}
                iconKey={resolveCategoryIconKey(
                  p.category.slug,
                  p.category.name,
                )}
              />
            </div>
            <article className="min-w-0 self-center md:py-3">
              <ProductPurchasePanel
                key={p.id}
                whatsappNumber=""
                display={{ brand, title, label, size, intro }}
                productId={p.id}
                name={p.name}
                slug={p.slug}
                imageUrl={image}
                category={p.category.name}
                sellingPrice={Number(p.sellingPrice)}
                mrp={p.mrp == null ? null : Number(p.mrp)}
                stockQuantity={p.stockQuantity}
                discountPercentage={
                  p.discountPercentage == null
                    ? null
                    : Number(p.discountPercentage)
                }
                flashSalePrice={
                  p.flashSalePrice == null ? null : Number(p.flashSalePrice)
                }
                flashSaleStart={p.flashSaleStart?.toISOString() || null}
                flashSaleEnd={p.flashSaleEnd?.toISOString() || null}
                isFlashSale={p.isFlashSale}
                campaignPrice={
                  p.campaignPrice == null ? null : Number(p.campaignPrice)
                }
                campaignStart={p.campaignStart?.toISOString() || null}
                campaignEnd={p.campaignEnd?.toISOString() || null}
                variants={variants}
                freeDeliveryThreshold={
                  cartSettings?.freeDeliveryThreshold ?? null
                }
              />
            </article>
          </div>
          <ProductSections key={p.id} sections={sections} />
          {wa && (
            <WhatsAppOrderLink
              variant="product"
              href={`https://api.whatsapp.com/send?phone=${wa}&text=${message}`}
            />
          )}
          <div className="mt-8 space-y-8">
            {related.length > 0 && (
              <FrequentlyBoughtTogether
                anchor={{
                  id: p.id,
                  name: p.name,
                  slug: p.slug,
                  price: prices.price,
                  imageUrl: image,
                  category: p.category.name,
                }}
                items={related}
              />
            )}
            <ProductRecommendationSections
              productId={p.id}
              categoryId={p.category.id}
              brandName={p.brandName}
            />
            <RecentlyViewed
              current={{
                id: p.id,
                name: p.name,
                slug: p.slug,
                price: prices.price,
                imageUrl: image,
                category: p.category.name,
              }}
            />
            <section className="rounded-2xl bg-white p-5 sm:p-7">
              <ProductReviews
                productId={p.id}
                initialReviewCount={reviewStats?._count.rating || 0}
              />
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
