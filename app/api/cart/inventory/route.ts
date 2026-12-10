import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const productIds = (request.nextUrl.searchParams.get("productIds") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  if (productIds.length === 0) {
    return NextResponse.json({ products: {}, variants: {} });
  }

  const [products, variants] = await Promise.all([
    prisma.product.findMany({
      where: { id: { in: productIds }, isActive: true, deletedAt: null },
      select: { id: true, stockQuantity: true, inStock: true },
    }),
    prisma.productVariant.findMany({
      where: { productId: { in: productIds }, isActive: true },
      select: { id: true, stockQuantity: true, inStock: true },
    }),
  ]);

  return NextResponse.json({
    products: Object.fromEntries(products.map((product) => [
      product.id,
      {
        stockQuantity: product.inStock ? Math.max(0, product.stockQuantity) : 0,
      },
    ])),
    variants: Object.fromEntries(variants.map((variant) => [
      variant.id,
      {
        stockQuantity: variant.inStock ? Math.max(0, variant.stockQuantity) : 0,
      },
    ])),
  });
}
