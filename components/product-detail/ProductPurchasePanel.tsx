"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Banknote,
  Minus,
  Plus,
  ShoppingCart,
  Truck,
} from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { getEffectivePrices } from "@/lib/pricing";
import { trackAddToCart } from "@/lib/trackEvent";

type Variant = {
  id: string;
  variantName: string;
  unitLabel: string;
  sizeLabel: string | null;
  mrp: number | null;
  sellingPrice: number;
  discountPercentage: number | null;
  stockQuantity: number;
  isDefault: boolean;
};
type Props = {
  productId: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  category: string;
  sellingPrice: number;
  mrp: number | null;
  stockQuantity: number;
  discountPercentage: number | null;
  flashSalePrice: number | null;
  flashSaleStart: string | null;
  flashSaleEnd: string | null;
  isFlashSale: boolean;
  campaignPrice: number | null;
  campaignStart: string | null;
  campaignEnd: string | null;
  variants: Variant[];
  freeDeliveryThreshold: number | null;
  // Older clients call .replace() on this prop. An empty string leaves the link to the server.
  whatsappNumber: string;
  display?: {
    brand: string;
    title: string;
    size: string;
    label: string;
    intro: string;
  };
};
const money = (n: number) =>
  "৳" + n.toLocaleString("bn-BD", { maximumFractionDigits: 2 });

export function ProductPurchasePanel(p: Props) {
  const router = useRouter();
  const { addItem, openDrawer, total, items } = useCart();
  const [requestedQty, setQty] = useState(1);
  const first =
    p.variants.find((v) => v.isDefault && v.stockQuantity > 0) ??
    p.variants.find((v) => v.stockQuantity > 0) ??
    p.variants.find((v) => v.isDefault) ??
    p.variants[0];
  const [variantId, setVariantId] = useState(first?.id ?? null);
  const variant = p.variants.find((v) => v.id === variantId) ?? first;
  const base = useMemo(
    () =>
      getEffectivePrices({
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
      }),
    [p],
  );
  const price = variant ? variant.sellingPrice : base.price;
  const effectiveMrp = variant?.mrp ?? base.mrp;
  const discount = variant?.discountPercentage ?? base.discountPercent;
  const stock = variant?.stockQuantity ?? p.stockQuantity;
  const out = stock <= 0;
  const cartLine = items.find(
    (item) =>
      item.productId === p.productId &&
      (variant ? item.variantId === variant.id : !item.variantId),
  );
  const availableToAdd = Math.max(0, stock - (cartLine?.quantity ?? 0));
  const qty = Math.max(1, Math.min(requestedQty, availableToAdd));
  const add = (checkout = false) => {
    if (out || qty > availableToAdd) return;
    addItem(
      {
        id: variant ? `${p.productId}-${variant.id}` : p.productId,
        productId: p.productId,
        variantId: variant?.id,
        variantLabel: variant?.variantName,
        name: variant ? `${p.name} — ${variant.variantName}` : p.name,
        price,
        quantity: qty,
        image: p.imageUrl ?? undefined,
        type: "PRODUCT",
        category: p.category,
        mrp: effectiveMrp,
        slug: p.slug,
        unitLabelBn: variant?.unitLabel,
        stockQuantity: stock,
      },
      { silent: checkout },
    );
    trackAddToCart(
      {
        item_id: p.productId,
        item_name: p.name,
        item_category: p.category,
        price,
        quantity: qty,
      },
      "buy_box",
    );
    if (checkout) {
      try {
        sessionStorage.setItem("halalzi_checkout_source", "buy_now");
      } catch {
        // Tracking storage is optional in embedded browsers.
      }
      router.push("/checkout");
    } else {
      openDrawer();
    }
  };
  const disabled = out || availableToAdd < qty;
  // Pre-redesign pages can still supply the previous payload during navigation.
  const size = variant?.sizeLabel || p.display?.size;
  const threshold = p.freeDeliveryThreshold ?? 0;
  const qualifies = total + (disabled ? 0 : qty * price) >= threshold;
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-base font-bold text-purchase [overflow-wrap:anywhere] lg:text-lg">
          {p.display?.brand || p.category}
        </p>
        <span
          role="status"
          className={`flex shrink-0 items-center gap-1.5 text-sm font-semibold ${stock <= 5 ? "text-red-700" : "text-[#18734b]"}`}
        >
          <span className="size-1.5 rounded-full bg-current" />
          {out
            ? "স্টক শেষ"
            : stock <= 5
              ? "মাত্র " + stock.toLocaleString("bn-BD") + "টি বাকি"
              : "স্টকে আছে"}
        </span>
      </div>
      <h1
        aria-label={p.name}
        className="mt-1 text-[1.75rem] font-bold leading-[1.18] tracking-[-0.025em] text-[#142d30] [overflow-wrap:anywhere] lg:text-4xl"
      >
        {p.display?.title || p.name}
      </h1>
      {(size || p.display?.label) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-[15px] text-[#425c60] lg:text-base">
          {p.display?.label && <span>{p.display.label}</span>}
          {size && (
            <span className="rounded-md bg-[#edf7f5] px-2.5 py-1 text-sm font-semibold text-purchase">
              {size}
            </span>
          )}
        </div>
      )}
      {p.display?.intro && (
        <p className="mt-2.5 text-[15px] leading-relaxed text-[#425c60] [overflow-wrap:anywhere] lg:mt-4 lg:text-base">
          {p.display.intro}
        </p>
      )}
      <div className="mt-4 space-y-3 border-t border-store-line pt-3 lg:mt-6 lg:space-y-5 lg:pt-5">
        {p.variants.length > 0 && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-slate-700">
              ভেরিয়েন্ট
            </legend>
            <div className="flex flex-wrap gap-2">
              {p.variants.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={v.id === variant?.id}
                  disabled={v.stockQuantity <= 0}
                  onClick={() => {
                    setVariantId(v.id);
                    setQty(1);
                  }}
                  className={`min-h-11 rounded-xl border px-4 text-sm font-semibold disabled:opacity-40 ${v.id === variant?.id ? "border-teal-700 bg-teal-50 text-teal-900" : "border-slate-200 bg-white"}`}
                >
                  {v.variantName} · {money(v.sellingPrice)}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex flex-wrap items-center gap-x-2.5 gap-y-1"
            aria-live="polite"
          >
            <strong className="text-[28px] leading-tight text-[#142d30] lg:text-3xl">
              {money(price)}
            </strong>
            {discount > 0 && effectiveMrp > price && (
              <>
                <del className="text-sm text-slate-600">
                  {money(effectiveMrp)}
                </del>
                <span className="rounded-md bg-offer px-2 py-1 text-xs font-bold text-white">
                  -{Math.round(discount)}%
                </span>
              </>
            )}
          </div>
          {!out && (
            <div className="flex items-center rounded-xl border border-store-line">
              <button
                type="button"
                onClick={() => setQty(qty - 1)}
                disabled={qty <= 1}
                className="grid size-11 place-items-center disabled:opacity-40"
                aria-label="পরিমাণ কমান"
              >
                <Minus className="size-4" />
              </button>
              <output
                className="min-w-6 text-center font-bold"
                aria-label="পরিমাণ"
              >
                {qty.toLocaleString("bn-BD")}
              </output>
              <button
                type="button"
                onClick={() => setQty(qty + 1)}
                disabled={qty >= availableToAdd}
                className="grid size-11 place-items-center disabled:opacity-40"
                aria-label="পরিমাণ বাড়ান"
              >
                <Plus className="size-4" />
              </button>
            </div>
          )}
        </div>
        {!out && availableToAdd <= qty && (
          <p className="text-sm font-semibold text-red-700" role="status">
            {availableToAdd
              ? availableToAdd.toLocaleString("bn-BD") +
                "টির বেশি নেওয়া যাবে না"
              : "সর্বোচ্চ স্টক ইতিমধ্যে কার্টে আছে"}
          </p>
        )}
        {qty > 1 && (
          <p
            className="text-right font-semibold text-purchase"
            aria-live="polite"
          >
            মোট {money(price * qty)}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          <button
            type="button"
            disabled={disabled}
            onClick={() => add()}
            className="flex min-h-[50px] items-center justify-center gap-1.5 rounded-xl border border-purchase px-1 text-sm font-semibold text-purchase enabled:hover:bg-teal-50 disabled:border-store-line disabled:text-purchase-muted min-[360px]:text-[15px] lg:text-base"
          >
            <ShoppingCart className="size-[18px] shrink-0" aria-hidden />
            {out ? "স্টক শেষ" : "কার্টে যোগ করুন"}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => add(true)}
            className="flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-purchase px-1 text-[15px] font-bold text-white enabled:hover:bg-purchase-hover disabled:bg-purchase-soft disabled:text-purchase-muted lg:text-base"
          >
            এখনই কিনুন <ArrowRight className="size-[18px]" aria-hidden />
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-sm text-[#425c60]">
          {threshold > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <Truck className="size-[18px] text-purchase" aria-hidden />
              {qualifies
                ? "ফ্রি ডেলিভারি"
                : money(threshold) + " থেকে ফ্রি ডেলিভারি"}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <Banknote className="size-[18px] text-purchase" aria-hidden />
            ক্যাশ অন ডেলিভারি
          </span>
        </div>
      </div>
    </>
  );
}
