import { describe, expect, it } from "vitest";
import { getProductCardDisplay } from "@/lib/product-card-display";

describe("product card display", () => {
  it.each([
    ["Bioderma Photoderm Max SPF50+ Cream 40ml", "BIODERMA", "Photoderm Max SPF50+ Cream", "40 ml"],
    ["Cetaphil Gentle Skin Cleanser 236ml", "CETAPHIL", "Gentle Skin Cleanser", "236 ml"],
    ["Simple Kind To Skin Protecting Light 125ml", "SIMPLE", "Kind To Skin Protecting Light", "125 ml"],
    ["Aposty Cream 15g", "APOSTY", "Cream", "15 g"],
  ])("separates the brand and pack size of %s", (name, brand, title, size) => {
    const product = Object.freeze({ type: "GENERAL", name, brandName: brand });
    expect(getProductCardDisplay(product)).toEqual({ title, brand, size });
  });

  it("matches a supplied size despite spacing and case", () => {
    expect(getProductCardDisplay({
      type: "GENERAL", name: "SPF50+ - 12.5ML", sizeLabel: "12.5 ml",
    })).toEqual({ title: "SPF50+", brand: "", size: "12.5 ml" });
  });

  it("keeps a brand-only title and does not remove a partial brand match", () => {
    expect(getProductCardDisplay({
      type: "GENERAL", name: "Nivea 50ml", brandName: "NIVEA",
    })).toEqual({ title: "Nivea", brand: "", size: "50 ml" });
    expect(getProductCardDisplay({
      type: "GENERAL", name: "Simplex Cream", brandName: "Simple",
    })).toEqual({ title: "Simplex Cream", brand: "Simple", size: "" });
  });

  it.each(["Set 2 x 50ml", "Set 50ml + 20ml", "Pure 10% Serum", "Cream 15g (mini)"])(
    "does not guess a pack size for %s", (name) => {
      expect(getProductCardDisplay({ type: "GENERAL", name })).toEqual({
        title: name, brand: "", size: "",
      });
    },
  );

  it("preserves differing pack details and medicinal strengths", () => {
    expect(getProductCardDisplay({
      type: "GENERAL", name: "Refill 75ml", sizeLabel: "Pack of 2",
    })).toMatchObject({ title: "Refill 75ml", size: "Pack of 2" });
    expect(getProductCardDisplay({
      type: "MEDICINE", name: "Sample 1g", brandName: "Sample", packSize: "1 strip",
    })).toEqual({ title: "Sample 1g", brand: "Sample", size: "1 strip" });
  });
});
