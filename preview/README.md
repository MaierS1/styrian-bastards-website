# Virtual Bastard 2.0 – isolated homepage preview
V2 issue: https://github.com/MaierS1/styrian-bastards-manager-v2/issues/102

This branch is **not a production release**. Existing website script delegates to the new module only on the exact HTTPS branch alias `virtual-bastard-v2-preview.styrian-bastards-website.pages.dev` with `vbpreview=1`. No V1 requests/fallback in the V2 preview. The standalone preview page avoids unrelated homepage data sources; existing public site scripts are otherwise unchanged. The V2 branch alias must be available from the existing Cloudflare Pages project. Do not create a hosting project or weaken domain protection if it is unavailable.

The common public code, original pure intent modules and original public FAQ seeds are synced from the V2 foundation branch; the static site does not import from V1 or any paid AI service. Before approving a release compare shared files byte-for-byte with the approved V2 commit. The website preview uses the existing Staging publishable browser key; no service role or user credentials. Fixed public read RPCs only; no chat history/storage, no personal reads, no actions. Known historical FAQ claims are blocked until reviewed.

Test: `node --test scripts/virtual-bastard-preview.test.mjs`. Real browser validation still required. The exact branch alias is a configuration assumption until verified. Production activation and central knowledge publishing require a separate release decision; do not merge this preview to main.

Browser verification on the branch alias: actual V2 Staging game list (5 results), truthful empty events, private profile refusal, public search result. On the homepage, mobile cookie banner could cover the chat; widget stays hidden while the existing consent banner is visible and reappears after the visitor makes their own choice. No consent setting is altered by the widget.

The existing member-area page, on the same exact preview origin and opt-in, now replaces its legacy V1 login/content with an explicit navigation link to the existing protected V2 staging branch profile. The public widget and homepage member-area navigation preserve this opt-in. No password, user identifier, JWT or session travels between origins. The normal production member area remains unchanged.

### Central knowledge
The explicit "Vereinswissen: Stichwort" mode only calls the fixed Staging public RPC `vb_public_knowledge` (no authentication, request text, cookies or member identifiers). Only reviewed public published entries are displayed; drafts, archived versions and internal knowledge are never requested. If the published feed is empty or unavailable, this mode does not fall back to the legacy FAQ. Normal public questions still use the existing reviewed-facts guard while the 38 imported drafts await editorial review. No production publication.

### 2.1 / 2.2 branch preview (2026-12-26)
Cloudflare check run for ed7a832 reports that the branch hostname is truncated to `virtual-bastard-21-22-previe.styrian-bastards-website.pages.dev`. Use that exact alias with `?vbpreview=1`. Unknown immutable Pages preview deployment hosts do not enable the assistant or legacy V1 fallback. Production origins remain separately gated.

### Automatic source awareness
The existing static `npm run build` generates `dist/vb-knowledge-sources.json` on every deployment from the same-site public sitemap and explicitly indexable static HTML head metadata. New sitemap pages with public robots index markers appear automatically; changed HTML gets a SHA-256 fingerprint. The file contains path, title, public description, optional sitemap lastmod, and fingerprint only. No raw HTML/body, no auth, no secrets, no external crawler, no extra service. Only this public file has CORS. V2 and public chat read it fresh on explicit source questions (`Homepagewissen: Stichwort`), not as a substitute for reviewed knowledge or the existing live public V2 feeds. New/changed/removed sources are shown in the V2 editorial review; no automatic publishing or deletion. Verify the actual Cloudflare build emits the index before release.
