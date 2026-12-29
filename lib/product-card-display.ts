type CardProduct = {
  name: string;
  type: "GENERAL" | "MEDICINE";
  brandName?: string | null;
  sizeLabel?: string | null;
  packSize?: string | null;
};

const trailingSize = /\s(\d+(?:\.\d+)?\s*(?:ml|l|g|gm|kg|oz|pcs))$/i;
const packSeparator = /(?:[×/]|(?:\d|\s)x|\s\+|(?:ml|g|oz|pcs)\+)$/i;

function formatSize(value: string) {
  return value.replace(
    /^(\d+(?:\.\d+)?)\s*(ml|l|g|gm|kg|oz|pcs)$/i,
    (_, count, unit) => count + " " + unit.toLowerCase(),
  );
}

/** Split only unambiguous catalogue text for display. Keep the original name for links and cart. */
export function getProductCardDisplay(product: CardProduct) {
  let title = product.name.trim();
  let brand = product.brandName?.trim() || "";
  let size = formatSize(
    product.sizeLabel?.trim() || product.packSize?.trim() || "",
  );
  if (product.type === "MEDICINE") return { title, brand, size };

  const match = trailingSize.exec(title);
  if (match) {
    const suffix = formatSize(match[1]);
    const base = title.slice(0, match.index).trimEnd().replace(/[-–—,]$/, "").trimEnd();
    // A single unit in a kit (e.g. "2 x 50 ml") is not its total pack size.
    if (base && !packSeparator.test(base) && (!size || size === suffix)) {
      title = base;
      size = suffix;
    }
  }

  const prefix = brand.toLowerCase();
  if (brand && title.toLowerCase() === prefix) {
    brand = "";
  } else if (brand && title.toLowerCase().startsWith(prefix + " ")) {
    const rest = title.slice(brand.length).trim().replace(/^[-–—]\s+/, "");
    if (rest) title = rest;
  }

  return { title, brand, size };
}
