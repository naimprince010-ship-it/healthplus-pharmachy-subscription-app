"use client";

import { flushSync } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import {
  ShoppingCart,
  User,
  Search,
  X,
  ChevronDown,
  Loader2,
  MapPin,
} from "lucide-react";
import { useState, useEffect, useRef, useCallback } from "react";
import { useSession, signOut } from "next-auth/react";
import { useCart } from "@/contexts/CartContext";
import { HalalziWordmark } from "./HalalziWordmark";
import { WhatsAppIcon } from "./icons/WhatsAppIcon";
import { WhatsAppOrderLink } from "./WhatsAppOrderLink";
import { CartDrawer } from "./CartDrawer";
import { useAuthModal } from "@/contexts/AuthModalContext";
import {
  isGroceryShopEnabled,
  isMedicineShopEnabled,
} from "@/lib/site-features";
import { trackWhatsAppClick } from "@/lib/trackEvent";
import { collectionUrl } from "@/lib/home-collections";
import { getStorefrontImageUrl } from "@/lib/image-url";
import {
  rememberDeliveryZone,
  useDeliveryZonePreference,
  type DeliveryZonePreference,
} from "@/lib/delivery-zone-preference";

interface SearchSuggestion {
  id: string;
  name: string;
  imageUrl: string | null;
  price: number;
  manufacturer: string | null;
  slug: string;
  href: string;
  sizeLabel: string | null;
}

interface MedEasyHeaderProps {
  storeName?: string;
  freeDeliveryThreshold?: number | null;
  whatsappNumber?: string;
}

export function MedEasyHeader({
  freeDeliveryThreshold = null,
  whatsappNumber = "",
}: MedEasyHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: session } = useSession();
  const { itemCount, total, isInitialized, openDrawer } = useCart();
  const { openModal } = useAuthModal();
  const deliveryPreference = useDeliveryZonePreference();
  const userId = session?.user?.id;
  const [savedDelivery, setSavedDelivery] = useState<{
    userId: string;
    zone: DeliveryZonePreference | null;
  } | null>(null);
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZonePreference[]>([]);
  const [deliveryZoneId, setDeliveryZoneId] = useState("");
  const [deliveryStatus, setDeliveryStatus] = useState<"loading" | "ready" | "error">("loading");
  const deliveryDialog = useRef<HTMLDialogElement>(null);
  const deliveryRequest = useRef<AbortController | null>(null);
  const deliveryZone = deliveryPreference ?? (savedDelivery?.userId === userId ? savedDelivery?.zone : null);
  const deliveryLabel = deliveryZone ? `ডেলিভারি: ${deliveryZone.name}` : "ডেলিভারি এলাকা বাছুন";
  const hasDeliveryPreference = Boolean(deliveryPreference);

  useEffect(() => {
    if (!userId || hasDeliveryPreference) return;
    const request = new AbortController();
    void fetch("/api/user/addresses", { signal: request.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const { addresses } = await response.json() as {
          addresses: { isDefault: boolean; zone: DeliveryZonePreference }[];
        };
        if (!request.signal.aborted) {
          setSavedDelivery({ userId, zone: addresses.find((address) => address.isDefault)?.zone ?? null });
        }
      })
      .catch(() => {});
    return () => request.abort();
  }, [userId, hasDeliveryPreference]);

  async function openDeliveryPicker() {
    deliveryRequest.current?.abort();
    const request = new AbortController();
    deliveryRequest.current = request;
    setDeliveryZoneId(deliveryZone?.id ?? "");
    setDeliveryStatus("loading");
    deliveryDialog.current?.showModal();

    try {
      const response = await fetch("/api/zones", { signal: request.signal });
      if (!response.ok) throw new Error("Failed to load delivery zones");
      const { zones } = await response.json() as { zones: DeliveryZonePreference[] };
      if (!request.signal.aborted) {
        setDeliveryZones(zones);
        setDeliveryStatus("ready");
      }
    } catch {
      if (!request.signal.aborted) setDeliveryStatus("error");
    }
  }

  // Hide header on mobile for checkout, cart, order-success, and order tracking pages (they have their own headers)
  const hideOnMobile =
    pathname === "/checkout" ||
    pathname === "/cart" ||
    pathname === "/order-success" ||
    pathname.startsWith("/orders/") ||
    pathname.startsWith("/products/");
  const [mounted, setMounted] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const query = searchQuery.trim();
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const mobileSearchTrigger = useRef<HTMLButtonElement>(null);
  const mobileSearchDialog = useRef<HTMLDivElement>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const dialog = mobileSearchDialog.current;
    if (!mobileSearchOpen || !dialog) return;
    const viewport = window.visualViewport;
    const desktop = window.matchMedia("(min-width: 48rem)");
    const syncViewport = () => {
      if (!viewport) return;
      dialog.style.setProperty("--search-viewport-height", viewport.height + "px");
      dialog.style.setProperty("--search-viewport-top", viewport.offsetTop + "px");
    };
    const closeOnDesktop = () => {
      if (desktop.matches) setMobileSearchOpen(false);
    };
    syncViewport();
    viewport?.addEventListener("resize", syncViewport);
    viewport?.addEventListener("scroll", syncViewport);
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      viewport?.removeEventListener("resize", syncViewport);
      viewport?.removeEventListener("scroll", syncViewport);
      desktop.removeEventListener("change", closeOnDesktop);
    };
  }, [mobileSearchOpen]);

  useEffect(() => {
    setSuggestions([]);
    setShowSuggestions(false);
    setIsLoadingSuggestions(Boolean(query));
    if (!query) return;

    const request = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: query, limit: "10", mode: "suggestions" });
        const response = await fetch(`/api/search?${params}`, { signal: request.signal });
        if (!response.ok) throw new Error("Search failed");
        const data = await response.json();
        if (!request.signal.aborted) {
          setSuggestions(data.items ?? []);
          setShowSuggestions(true);
        }
      } catch {
        if (!request.signal.aborted) setSuggestions([]);
      } finally {
        if (!request.signal.aborted) setIsLoadingSuggestions(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [query]);

  // Handle click outside to close dropdowns
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(event.target as Node)
      ) {
        setUserMenuOpen(false);
      }
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Handle ESC key to close suggestions
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setShowSuggestions(false);
    }
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
      setMobileSearchOpen(false);
      setShowSuggestions(false);
      setSearchQuery("");
    }
  };

  const handleSuggestionClick = () => {
    setShowSuggestions(false);
    setMobileSearchOpen(false);
    setSearchQuery("");
  };

  const closeMobileSearch = () => {
    handleSuggestionClick();
    mobileSearchTrigger.current?.focus({ preventScroll: true });
  };

  const profileHref = !session
    ? "/auth/signin"
    : session.user?.role === "ADMIN"
      ? "/admin"
      : "/dashboard";

  const searchPlaceholder =
    isMedicineShopEnabled() && isGroceryShopEnabled()
      ? "কসমেটিক্স বা গ্রোসারি খুঁজুন..."
      : isMedicineShopEnabled()
        ? "কসমেটিক্স ও বিউটি পণ্য খুঁজুন..."
        : isGroceryShopEnabled()
          ? "কসমেটিক্স বা গ্রোসারি খুঁজুন..."
          : "কসমেটিক্স ও পণ্য খুঁজুন...";
  const cleanWhatsApp = whatsappNumber.replace(/\D/g, "");
  const hasDeliveryProgress =
    mounted &&
    isInitialized &&
    Boolean(freeDeliveryThreshold && freeDeliveryThreshold > 0) &&
    total > 0;
  const deliveryRemaining = freeDeliveryThreshold
    ? Math.max(0, freeDeliveryThreshold - total)
    : 0;
  const deliveryProgress = freeDeliveryThreshold
    ? Math.min(100, (total / freeDeliveryThreshold) * 100)
    : 0;
  const headerContainer = "mx-auto w-full max-w-[1320px] px-4 lg:px-6";

  return (
    <>
      <header
        className={`sticky top-0 z-50 w-full bg-[#0B4F4A] shadow-sm md:bg-white ${hideOnMobile ? "hidden lg:block" : ""}`}
      >
        <div className="hidden bg-[#0B4F4A] text-[13px] text-white md:block">
          <div
            className={`${headerContainer} grid h-9 grid-cols-3 items-center`}
          >
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={openDeliveryPicker}
              className="inline-flex min-h-9 min-w-0 items-center gap-1 justify-self-start hover:underline"
            >
              <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="truncate">{deliveryLabel}</span>
            </button>
            <div
              className="flex min-w-0 items-center justify-center gap-2 text-center"
              aria-live="polite"
            >
              <span className="truncate">
                {hasDeliveryProgress
                  ? deliveryRemaining > 0
                    ? `আর ৳${Math.ceil(deliveryRemaining)} কিনলেই ফ্রি ডেলিভারি`
                    : "ফ্রি ডেলিভারি পেয়েছেন!"
                  : `${freeDeliveryThreshold ? `৳${freeDeliveryThreshold}+ অর্ডারে ফ্রি ডেলিভারি · ` : ""}ক্যাশ অন ডেলিভারি`}
              </span>
              {hasDeliveryProgress && (
                <span
                  className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-white/25"
                  aria-label="ফ্রি ডেলিভারি প্রগ্রেস"
                >
                  <span
                    className="block h-full rounded-full bg-[#F59E0B] transition-[width] duration-300"
                    style={{ width: `${deliveryProgress}%` }}
                  />
                </span>
              )}
            </div>
            <Link
              href="/orders"
              className="inline-flex min-h-11 items-center justify-end text-right font-semibold hover:underline"
            >
              অর্ডার ট্র্যাক করুন
            </Link>
          </div>
        </div>
        <div className={headerContainer}>
          <div className="flex h-12 items-center justify-between gap-2 text-white md:hidden">
            <Link href="/" aria-label="Halalzi হোম" className="flex min-h-11 shrink-0 items-center rounded-sm">
              <HalalziWordmark />
            </Link>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={deliveryLabel}
              onClick={openDeliveryPicker}
              className="ml-auto flex min-h-11 min-w-0 items-center gap-1 text-[13px] font-medium text-white"
            >
              <MapPin aria-hidden className="size-4 shrink-0" />
              <span className="truncate">{deliveryZone?.name || "এলাকা বাছুন"}</span>
              <ChevronDown aria-hidden className="size-3.5 shrink-0" />
            </button>
            {cleanWhatsApp && (
              <a
                href={`https://api.whatsapp.com/send?phone=${cleanWhatsApp}`}
                target="_blank"
                rel="noreferrer"
                aria-label="WhatsApp-এ অর্ডার"
                onClick={() => trackWhatsAppClick("header_mobile")}
                className="flex size-11 shrink-0 items-center justify-center rounded-full text-white"
              >
                <WhatsAppIcon />
              </a>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 pb-2.5 md:h-16 md:pb-0 lg:h-[72px] lg:gap-4">
            <Link
              prefetch
              href="/"
              aria-label="Halalzi হোম"
              className="hidden min-h-11 shrink-0 items-center rounded-sm text-purchase-hover md:flex"
            >
              <HalalziWordmark />
            </Link>

            {/* Desktop Search Bar */}
            <div
              className="mx-1 hidden min-w-0 max-w-[680px] flex-1 md:flex lg:mx-4"
              ref={searchContainerRef}
            >
              <form onSubmit={handleSearch} className="relative w-full">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={handleKeyDown}
                  onFocus={() =>
                    suggestions.length > 0 && setShowSuggestions(true)
                  }
                  placeholder={searchPlaceholder}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3 pr-12 text-gray-900 placeholder-shown:text-ellipsis placeholder:text-purchase-muted focus:border-purchase focus:bg-white focus:outline-none focus:ring-2 focus:ring-purchase max-lg:placeholder:text-sm lg:pl-5"
                />
                <button
                  type="submit"
                  aria-label="Search"
                  className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg bg-purchase text-white transition-colors hover:bg-purchase-hover"
                >
                  <Search className="h-4 w-4" />
                </button>

                {/* Desktop Search Suggestions Dropdown */}
                {showSuggestions && (
                  <div className="absolute left-0 right-0 top-full mt-2 rounded-lg bg-white shadow-lg ring-1 ring-black/5 overflow-hidden z-50">
                    {isLoadingSuggestions ? (
                      <div className="flex items-center justify-center py-4">
                        <Loader2 className="h-5 w-5 animate-spin text-purchase-muted" />
                        <span className="ml-2 text-sm text-gray-500">
                          Searching...
                        </span>
                      </div>
                    ) : suggestions.length > 0 ? (
                      <div className="max-h-80 overflow-y-auto">
                        {suggestions.map((item) => (
                          <Link
                            key={item.id}
                            href={item.href}
                            onClick={handleSuggestionClick}
                            prefetch={false}
                            className="flex w-full items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors text-left"
                          >
                            <div className="h-12 w-12 flex-shrink-0 rounded-lg bg-gray-100 overflow-hidden">
                              {item.imageUrl ? (
                                <Image unoptimized width={48} height={48}
                                  src={
                                    getStorefrontImageUrl(item.imageUrl) ||
                                    "/placeholder-medicine.png"
                                  }
                                  alt={item.name}
                                  className="h-full w-full object-contain"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-purchase-muted text-xs">
                                  ছবি নেই
                                </div>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-900 truncate">
                                {item.name}
                                {item.sizeLabel ? ` ${item.sizeLabel}` : ""}
                              </p>
                              {item.manufacturer && (
                                <p className="text-xs text-gray-500 truncate">
                                  {item.manufacturer}
                                </p>
                              )}
                            </div>
                            <div className="flex-shrink-0 text-sm font-semibold text-purchase">
                              ৳{item.price}
                            </div>
                          </Link>
                        ))}
                      </div>
                    ) : query.length >= 1 ? (
                      <div className="py-4 text-center text-sm text-gray-500">
                        No products found
                      </div>
                    ) : null}
                  </div>
                )}
              </form>
            </div>

            {/* Mobile Search Bar - inline in header */}
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label="পণ্য বা ব্র্যান্ড খুঁজুন"
              aria-expanded={mobileSearchOpen}
              ref={mobileSearchTrigger}
              onClick={() => flushSync(() => setMobileSearchOpen(true))}
              className="flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-xl bg-white px-3.5 text-left text-[15px] text-purchase-muted md:hidden"
            >
              <Search aria-hidden className="size-[19px] shrink-0 text-purchase" />
              <span className="truncate">{searchQuery || "পণ্য বা ব্র্যান্ড খুঁজুন"}</span>
            </button>

            {/* Right Side Actions */}
            <div className="hidden items-center gap-2 md:flex lg:gap-4">
              {cleanWhatsApp && (
                <WhatsAppOrderLink
                  variant="header"
                  href={`https://api.whatsapp.com/send?phone=${cleanWhatsApp}`}
                  onClick={() => trackWhatsAppClick("header_desktop")}
                />
              )}
              {/* Cart - Desktop only */}
              <button
                onClick={openDrawer}
                className="relative hidden h-11 w-11 items-center justify-center rounded-full text-[#0B4F4A] transition-colors hover:bg-teal-50 md:flex"
                aria-label={`Cart${mounted && itemCount > 0 ? ` (${itemCount} items)` : ""}`}
              >
                <ShoppingCart className="h-5 w-5" />
                {mounted && itemCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-cart-badge px-1 text-xs font-bold text-white">
                    {itemCount > 99 ? "99+" : itemCount}
                  </span>
                )}
              </button>

              {/* User Menu - Desktop only */}
              <div className="relative hidden md:block" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  className="flex min-h-11 items-center gap-1 rounded-full px-2 py-1.5 text-[#173F3B] transition-colors hover:bg-teal-50"
                >
                  <User className="h-5 w-5" />
                  <span className="hidden sm:inline text-sm font-medium">
                    {mounted
                      ? session
                        ? session.user?.name?.split(" ")[0] || "Account"
                        : "Sign In"
                      : "Sign In"}
                  </span>
                  <ChevronDown className="h-4 w-4 hidden sm:block" />
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 mt-2 w-48 rounded-lg bg-white py-2 shadow-lg ring-1 ring-black/5">
                    {session ? (
                      <>
                        <Link
                          prefetch
                          href={profileHref}
                          className="block px-4 py-2 text-sm font-medium text-purchase hover:bg-gray-100"
                          onClick={() => setUserMenuOpen(false)}
                        >
                          {session.user?.role === "ADMIN"
                            ? "Admin Panel"
                            : "Dashboard"}
                        </Link>
                        <Link
                          prefetch
                          href="/orders"
                          className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                          onClick={() => setUserMenuOpen(false)}
                        >
                          আমার অর্ডার
                        </Link>
                        <hr className="my-1" />
                        <button
                          onClick={() => {
                            setUserMenuOpen(false);
                            signOut({ callbackUrl: "/" });
                          }}
                          className="block w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-gray-100"
                        >
                          Sign Out
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => {
                            setUserMenuOpen(false);
                            openModal();
                          }}
                          className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                        >
                          Sign In
                        </button>
                        <Link
                          prefetch
                          href="/auth/signup"
                          className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                          onClick={() => setUserMenuOpen(false)}
                        >
                          Create Account
                        </Link>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Search Modal */}
      {mobileSearchOpen && (
        <div
          ref={mobileSearchDialog}
          className="mobile-search-dialog motion-safe:animate-[search-expand_140ms_ease-out] fixed inset-x-0 top-[var(--search-viewport-top,0px)] z-[60] flex h-[var(--search-viewport-height,100dvh)] flex-col bg-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-store-ink md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="পণ্য খুঁজুন"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              closeMobileSearch();
              return;
            }
            if (event.key !== "Tab") return;
            const controls = event.currentTarget.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), a[href]");
            const first = controls[0];
            const last = controls[controls.length - 1];
            if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
              event.preventDefault();
              (event.shiftKey ? last : first)?.focus();
            }
          }}
        >
          <div className="flex h-16 shrink-0 items-center gap-2 border-b border-store-line pl-2 pr-3">
            <button
              type="button"
              onClick={closeMobileSearch}
              aria-label="Close search"
              className="flex h-11 w-11 items-center justify-center rounded-full text-gray-600 hover:bg-gray-100 shrink-0"
            >
              <X className="h-6 w-6" />
            </button>
            <form onSubmit={handleSearch} className="min-w-0 flex-1">
              <input
                type="search"
                enterKeyHint="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                aria-label="পণ্য বা ব্র্যান্ড খুঁজুন"
                placeholder="পণ্য বা ব্র্যান্ড খুঁজুন"
                className="min-h-11 w-full rounded-xl border border-purchase-muted bg-store-canvas px-3 text-base text-store-ink placeholder:text-purchase-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purchase"
                autoFocus
              />
            </form>
            <button
              type="submit"
              onClick={handleSearch}
              aria-label="Submit search"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-purchase text-white shrink-0"
            >
              <Search className="h-4 w-4" />
            </button>
          </div>

          {/* Mobile Search Suggestions */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {isLoadingSuggestions ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-purchase-muted" />
                <span className="ml-2 text-sm text-gray-500">খোঁজা হচ্ছে…</span>
              </div>
            ) : suggestions.length > 0 ? (
              <div>
                {suggestions.map((item) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={handleSuggestionClick}
                    prefetch={false}
                    className="flex w-full items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors text-left border-b border-gray-100"
                  >
                    <div className="h-14 w-14 flex-shrink-0 rounded-lg bg-gray-100 overflow-hidden">
                      {item.imageUrl ? (
                        <Image unoptimized width={56} height={56}
                          src={
                            getStorefrontImageUrl(item.imageUrl) ||
                            "/placeholder-medicine.png"
                          }
                          alt={item.name}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-purchase-muted text-xs">
                          ছবি নেই
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 line-clamp-2">
                        {item.name}
                        {item.sizeLabel ? ` ${item.sizeLabel}` : ""}
                      </p>
                      {item.manufacturer && (
                        <p className="text-xs text-gray-500 truncate mt-0.5">
                          {item.manufacturer}
                        </p>
                      )}
                    </div>
                    <div className="flex-shrink-0 text-sm font-semibold text-purchase">
                      ৳{item.price}
                    </div>
                  </Link>
                ))}
              </div>
            ) : query.length >= 2 ? (
              <div className="py-8 text-center text-sm text-gray-500">
                কোনো পণ্য পাওয়া যায়নি। অন্য নামে খুঁজে দেখুন।
              </div>
            ) : (
              <div className="p-4">
                <p className="mb-3 font-semibold text-store-ink">ক্যাটাগরি থেকে দেখুন</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    ["স্কিনকেয়ার", collectionUrl("skincare")],
                    ["মেকআপ", collectionUrl("makeup")],
                    ["হেয়ার কেয়ার", collectionUrl("hair")],
                    ["ফ্ল্যাশ সেল", "/flash-sale"],
                  ].map(([label, href]) => (
                    <Link key={href} href={href} onClick={handleSuggestionClick}
                      className="inline-flex min-h-11 items-center justify-center rounded-xl bg-purchase-soft px-4 text-sm font-semibold text-purchase-hover">
                      {label}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Cart Drawer */}
      <dialog
        ref={deliveryDialog}
        onClose={() => deliveryRequest.current?.abort()}
        aria-labelledby="delivery-zone-title"
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-white p-5 text-gray-900 shadow-xl backdrop:bg-black/50"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const zone = deliveryZones.find(({ id }) => id === deliveryZoneId);
            if (deliveryStatus !== "ready" || !zone) return;
            rememberDeliveryZone(zone);
            deliveryDialog.current?.close();
          }}
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="delivery-zone-title" className="text-lg font-semibold">
              ডেলিভারি এলাকা বাছুন
            </h2>
            <button
              type="button"
              aria-label="বন্ধ করুন"
              onClick={() => deliveryDialog.current?.close()}
              className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-gray-100"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
          {deliveryStatus === "ready" && deliveryZones.length > 0 ? (
            <>
              <label htmlFor="header-delivery-zone" className="mb-1 block text-sm font-medium">
                ডেলিভারি জোন
              </label>
              <select
                id="header-delivery-zone"
                value={deliveryZoneId}
                onChange={(event) => setDeliveryZoneId(event.target.value)}
                className="min-h-11 w-full rounded-lg border border-gray-300 px-3 text-base"
                required
              >
                <option value="">এলাকা নির্বাচন করুন</option>
                {deliveryZones.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
              <button type="submit" className="mt-4 min-h-11 w-full rounded-lg bg-purchase px-4 font-semibold text-white">
                এলাকা সংরক্ষণ করুন
              </button>
            </>
          ) : (
            <p role="status" className="text-sm text-gray-600">
              {deliveryStatus === "loading"
                ? "ডেলিভারি এলাকা লোড হচ্ছে…"
                : deliveryStatus === "error"
                  ? "ডেলিভারি এলাকা লোড হয়নি। বন্ধ করে আবার চেষ্টা করুন।"
                  : "এখন কোনো ডেলিভারি এলাকা পাওয়া যাচ্ছে না।"}
            </p>
          )}
        </form>
      </dialog>
      <CartDrawer freeDeliveryThreshold={freeDeliveryThreshold} />
    </>
  );
}
