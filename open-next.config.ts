import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Every data-driven page is rendered on demand (force-dynamic), so there is no ISR to
// revalidate. Prerendered shells (e.g. the 404 page) are served straight from Workers assets.
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
  enableCacheInterception: true,
});
