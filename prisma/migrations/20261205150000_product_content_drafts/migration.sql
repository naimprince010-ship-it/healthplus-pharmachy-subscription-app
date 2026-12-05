CREATE TABLE "ProductContentDraft" (
    "productId" TEXT PRIMARY KEY REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "sourceHash" TEXT NOT NULL,
    "sourceNotes" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "seoTitle" TEXT NOT NULL,
    "seoDescription" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1
);
