"use client";

import { useEffect, useRef, useState } from "react";
import { ShoppingCart, Plus, Minus, Check } from "lucide-react";
import {
  useCart,
  getCartItemKey,
  buildUnitLabelBn,
  SellingUnitType,
} from "@/contexts/CartContext";
import { Tooltip } from "@/components/ui/Tooltip";
import { trackAddToCart } from "@/lib/trackEvent";
import { logProductInteraction } from "@/lib/logProductInteraction";

interface AddToCartButtonProps {
  medicineId?: string;
  productId?: string;
  name: string;
  price: number;
  image?: string;
  requiresPrescription?: boolean;
  stockQuantity?: number;
  className?: string;
  category?: string;
  genericName?: string;
  mrp?: number;
  slug?: string;
  type?: "MEDICINE" | "PRODUCT";
  sellingUnitType?: SellingUnitType;
  unitQuantity?: number;
  baseUnitLabelBn?: string;
  dosageForm?: string;
  tabletsPerStrip?: number;
  /** Solid orange (default) or lighter outline — better for dense product grids. */
  variant?: "solid" | "outline";
  analyticsSource?: "similar" | "brand" | "recent" | "delivery_offers";
}

export function AddToCartButton({
  medicineId,
  productId,
  name,
  price,
  image,
  requiresPrescription = false,
  stockQuantity = 0,
  className = "",
  category,
  genericName,
  mrp,
  slug,
  type = "MEDICINE",
  sellingUnitType,
  unitQuantity,
  baseUnitLabelBn,
  dosageForm,
  tabletsPerStrip,
  variant = "solid",
  analyticsSource,
}: AddToCartButtonProps) {
  const { addItem, updateQuantity, items } = useCart();
  const [justAdded, setJustAdded] = useState(false);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
  }, []);

  const itemId = medicineId || productId;
  const cartItem = itemId ? items.find((item) => {
    if (item.variantId || item.membershipPlanId) return false;
    if (medicineId && item.medicineId === medicineId) return true;
    if (productId && item.productId === productId) return true;
    return !item.medicineId && !item.productId && item.id === itemId;
  }) : undefined;
  const maxQuantity = Math.min(stockQuantity, cartItem?.stockQuantity ?? stockQuantity);
  const cartQty = cartItem?.quantity ?? 0;

  const handleAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (requiresPrescription || stockQuantity === 0 || !itemId || feedbackTimer.current) return;

    const unitLabelBn = buildUnitLabelBn({
      sellingUnitType,
      unitQuantity,
      baseUnitLabelBn,
      dosageForm,
      tabletsPerStrip,
    });

    addItem({
      id: itemId,
      medicineId,
      productId,
      name,
      price,
      image,
      type,
      category,
      genericName,
      mrp,
      slug,
      unitLabelBn,
      sellingUnitType,
      unitQuantity,
      baseUnitLabelBn,
      stockQuantity,
    });

    trackAddToCart(
      {
        item_id: itemId,
        item_name: name,
        item_category: category,
        price,
        quantity: 1,
      },
      analyticsSource,
    );

    logProductInteraction({
      kind: "ADD_TO_CART",
      productId: productId ?? undefined,
      medicineId: medicineId ?? undefined,
    });

    setJustAdded(true);
    feedbackTimer.current = setTimeout(() => {
      feedbackTimer.current = null;
      setJustAdded(false);
    }, 850);
  };

  const handleIncrease = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!cartItem || cartQty >= maxQuantity) return;
    updateQuantity(getCartItemKey(cartItem), cartQty + 1);
  };

  const handleDecrease = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!cartItem) return;
    updateQuantity(getCartItemKey(cartItem), cartQty - 1);
  };

  const isDisabled = requiresPrescription || stockQuantity === 0;

  const tooltipContent = requiresPrescription
    ? "Prescription required – please upload your prescription"
    : stockQuantity === 0
      ? "Out of stock"
      : "";

  const outlineTone = variant === "outline";

  if (cartQty > 0) {
    return (
      <div
        className={`flex items-center justify-between gap-1 overflow-hidden rounded-[10px] border ${
          outlineTone
            ? "border-gray-200 bg-slate-50"
            : "border-teal-200 bg-teal-50"
        } ${className}`}
      >
        <button
          type="button"
          onClick={handleDecrease}
          className={`flex h-full w-10 flex-shrink-0 items-center justify-center transition-colors ${
            outlineTone
              ? "text-slate-700 hover:bg-slate-100"
              : "text-teal-800 hover:bg-teal-100"
          }`}
          aria-label="Remove one"
        >
          <Minus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
        </button>

        <span className="flex-1 text-center text-sm font-bold text-teal-900 tabular-nums">
          <span className="sr-only" role="status">{justAdded ? "কার্টে যোগ হয়েছে" : ""}</span>
          <span className="inline-flex items-center gap-1">
            {justAdded && <Check aria-hidden="true" className="size-3" />}
            {cartQty}
          </span>
        </span>

        <button
          type="button"
          onClick={handleIncrease}
          disabled={cartQty >= maxQuantity}
          className={`flex h-full w-10 flex-shrink-0 items-center justify-center transition-colors disabled:opacity-40 ${
            outlineTone
              ? "text-slate-700 hover:bg-slate-100"
              : "text-teal-800 hover:bg-teal-100"
          }`}
          aria-label="Add one more"
        >
          <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
        </button>
      </div>
    );
  }

  // ── Not in cart yet ──
  const solidEnabled =
    "bg-purchase text-white hover:bg-purchase-hover hover:shadow-sm active:bg-teal-900";
  const outlineEnabled =
    "border border-purchase bg-white text-purchase hover:bg-purchase-soft active:scale-[0.98] shadow-sm";

  const button = (
    <button
      type="button"
      onClick={handleAdd}
      disabled={isDisabled}
      className={`flex items-center justify-center gap-1.5 rounded-lg whitespace-nowrap transition-all duration-300 ${
        isDisabled
          ? "cursor-not-allowed bg-purchase-soft text-purchase-muted px-3 text-sm font-semibold"
          : justAdded
            ? "bg-green-700 text-white px-3 py-2 text-sm font-semibold scale-95"
            : outlineTone
              ? `px-2.5 py-1.5 text-xs font-semibold ${outlineEnabled}`
              : `px-3 text-sm font-semibold ${solidEnabled}`
      } ${className}`}
    >
      {stockQuantity === 0 ? (
        <span>স্টক শেষ</span>
      ) : justAdded ? (
        <>
          <Check className="h-4 w-4 flex-shrink-0" />
          <span>যোগ হয়েছে!</span>
        </>
      ) : (
        <>
          <ShoppingCart className="h-4 w-4 flex-shrink-0" />
          <span className="hidden sm:inline">কার্টে যোগ করুন</span>
          <span className="inline sm:hidden">অ্যাড</span>
        </>
      )}
    </button>
  );

  if (isDisabled && tooltipContent) {
    return <Tooltip content={tooltipContent}>{button}</Tooltip>;
  }

  return button;
}
