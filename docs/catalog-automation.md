# Catalog draft automation

The worker is disabled until an admin enables it in `/admin/products/content`. Deployment alone does not turn on generation. Only the existing admin review flow can publish.

## Operation

- Configure server-only `OPENAI_API_KEY` and `CRON_SECRET` in the target environment. The existing `OPENAI_MODEL` setting is honored. Keep preview databases separate from production.
- The scheduler calls `GET /api/cron/catalog-content` with the cron bearer token every five minutes. Check that the host supports this frequency and the scheduled endpoint is active before enabling the worker. The readiness check only verifies presence of configuration.
- Choose a daily request limit between 1 and 288. The default is 96, normally one slot every 15 minutes. Reservations are distributed over the Bangladesh day and counted before a model call, including failed attempts. Missed slots are not backfilled. Pausing and resuming does not reset the count. This is a request cap for the worker only. Actual charges depend on the model and token usage.
- Start small. In **অটো খসড়া দেখুন**, review facts against labels, size, shade, claims and alternative searches before publishing. Existing aliases are retained. Remove conflicting suggestions. Approving a draft replaces description, features, specifications, SEO title, SEO description and keywords. The search name limit is 20 per product.
- To stop, choose **বন্ধ করুন**. A request already in flight may still incur charges. Its uncommitted result is dropped. Previously created drafts remain available. Pause before removing a deployment or changing providers.

## Recovery

The worker prioritizes available products, missing copy and popularity. It skips existing drafts and unchanged published or rejected versions. A price or stock sync alone does not trigger regeneration. When the product changed after drafting, discard the obsolete draft to queue the updated version. A transaction rejects an outdated approval or an alias collision.

A short database transaction locks the control setting and reserves one time slot. A lease allows recovery from interrupted requests. A SKU gets up to three attempts per source version. Quota and model configuration errors pause the worker immediately. Three consecutive generation failures also pause it. Check provider access and billing before resuming. After the per-product limit, correct its source facts or use the manual editor.

State is held in existing `Setting` entries keyed by `catalog-automation:control` and `catalog-automation:item:<productId>`. Review data uses `ProductContentDraft` with an `auto:` source version. No migration is required. Do not clear state to reset usage. The review workflow does not change price, inventory, SKU, slug, category or payment settings.

Run `npm test -- tests/catalog-automation.test.ts tests/catalog-content.test.ts` and `npm run typecheck` before release. Unit tests mock both the provider and database.
