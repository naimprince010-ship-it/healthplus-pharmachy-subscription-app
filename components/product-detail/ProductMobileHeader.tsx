"use client";
import Link from "next/link";
import { ArrowLeft, Search, Share2, ShoppingCart } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCart } from "@/contexts/CartContext";

export function ProductMobileHeader({
  category,
  name,
  url,
}: {
  category: string;
  name: string;
  url: string;
}) {
  const router = useRouter();
  const { itemCount, openDrawer } = useCart();
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center gap-1 border-b border-slate-200 bg-white px-2 text-slate-900 lg:hidden">
      <button
        type="button"
        onClick={() => router.back()}
        className="flex h-11 w-11 items-center justify-center"
        aria-label="পেছনে যান"
      >
        <ArrowLeft />
      </button>
      <Link
        href="/"
        className="flex min-w-0 flex-1 items-center gap-2 text-purchase-hover"
      >
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-purchase text-lg font-bold text-white"
        >
          H
        </span>
        <span className="text-xl font-bold tracking-tight">
          Halalzi
          <span className="hidden text-sm font-medium min-[350px]:inline">
            .com
          </span>
        </span>
        <span className="ml-2 hidden truncate border-l border-store-line pl-3 text-sm font-medium text-slate-600 min-[420px]:block">
          {category}
        </span>
      </Link>
      <Link
        href="/search"
        className="flex h-11 w-11 items-center justify-center"
        aria-label="খুঁজুন"
      >
        <Search />
      </Link>
      <button
        type="button"
        onClick={async () => {
          try {
            if (navigator.share) await navigator.share({ title: name, url });
            else await navigator.clipboard.writeText(url);
          } catch {}
        }}
        className="flex h-11 w-11 items-center justify-center"
        aria-label="শেয়ার করুন"
      >
        <Share2 />
      </button>
      <button
        type="button"
        onClick={openDrawer}
        className="relative flex h-11 w-11 items-center justify-center"
        aria-label="কার্ট খুলুন"
      >
        <ShoppingCart />
        {itemCount > 0 && (
          <span className="absolute right-0 top-0 rounded-full bg-red-600 px-1.5 text-[10px] text-white">
            {itemCount}
          </span>
        )}
      </button>
    </header>
  );
}
