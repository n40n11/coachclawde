# Legacy pages and canonical domain

Read [coordination and integration](README.md) before implementation. Follow [the development guide](../DEVELOPING.md) for tests, PRs, preview review and migration holds.

Route old public production entry points to https://coachclawde.almostprint.com. Inventory historical production aliases, GitHub Pages paths, old app links, invitation links, and sign-in callbacks. Record the equivalent canonical path for each, falling back to Home for retired pages without an equivalent. Preserve meaningful path, query, and fragment data and avoid loops. Keep PR previews usable.

**Ownership and integration.** Own redirect and legacy static-site configuration, first-party canonical link generation, and deployment notes. Coordinate auth callback paths with 01 and app-route mappings with 06. Identify the host that actually controls each redirect. If a redirect requires hosting-account changes, document the exact outstanding action separately from repository changes.

**Acceptance.** Check the original URL and final destination for a legacy root, nested route, and a URL with query and fragment. Verify invite and sign-in flows complete, canonical URLs stay canonical, and a PR preview stays on its preview host. Report which origin redirects were verified live and which still need deployment or host access.
