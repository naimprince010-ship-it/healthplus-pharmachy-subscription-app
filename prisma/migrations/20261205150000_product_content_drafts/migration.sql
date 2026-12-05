BEGIN;

CREATE TABLE "ProductContentDraft" (
    "productId" TEXT PRIMARY KEY REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "sourceHash" TEXT NOT NULL,
    "sourceNotes" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "seoTitle" TEXT NOT NULL,
    "seoDescription" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1
);

ALTER TABLE "ProductContentDraft" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "ProductContentDraft" FROM PUBLIC;

-- Supabase may grant table privileges to its API roles by default.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON TABLE "ProductContentDraft" FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE ALL ON TABLE "ProductContentDraft" FROM authenticated;
    END IF;
END;
$$;

COMMIT;
