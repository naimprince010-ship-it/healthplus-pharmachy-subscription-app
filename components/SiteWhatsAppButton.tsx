"use client";

import { usePathname } from "next/navigation";
import { WhatsAppButton } from "@/components/WhatsAppButton";

interface SiteWhatsAppButtonProps {
  phone?: string;
}

export function SiteWhatsAppButton({ phone }: SiteWhatsAppButtonProps) {
  const pathname = usePathname();

  // Keep the header action, without covering the mobile product grid.
  if (pathname === "/" || pathname === "/products" || pathname === "/flash-sale" || pathname.startsWith("/category/")) {
    return <WhatsAppButton phone={phone} className="hidden lg:block" />;
  }
  if (pathname === "/cart" || /^\/products\/[^/]+\/?$/.test(pathname)) {
    return null;
  }

  return <WhatsAppButton phone={phone} />;
}
