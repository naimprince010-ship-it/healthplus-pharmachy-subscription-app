"use client";

import { useEffect } from "react";
import { trackProductView } from "@/lib/trackEvent";

export function ProductViewTracker({
  id,
  name,
  price,
  category,
}: {
  id: string;
  name: string;
  price: number;
  category: string;
}) {
  useEffect(() => {
    return trackProductView({
      item_id: id,
      item_name: name,
      price,
      item_category: category,
    }, true);
  }, [category, id, name, price]);
  return null;
}
