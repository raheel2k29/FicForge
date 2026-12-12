# FicForge — Complete Platform Overview & Marketing Brief (For Muse AI)

**Live Portal:** `https://fic-forge-kif2.vercel.app`  
**Tagline:** *Where Stories Are Forged* — A modern serialized web-fiction & fanfiction publishing, reading, and creator-monetization platform.

---

## 1. Platform Overview & Positioning

**FicForge** is a full-stack web-fiction platform built for both **serialized Original Fiction authors** and **Fanfiction communities**, combining:
- Clean, distraction-free serialized reading with rich discovery filters
- A creator-first publishing studio (including bulk chapter importing & scheduled drops)
- Direct reader-to-author monetization via **Sparks** (virtual currency), **Fast Pass** early-access chapters, **VIP Memberships**, and **Story Spotlights**
- Industry-leading **82% Creator / 18% Platform** revenue split with PayPal payouts
- Built-in **DMCA Safe Harbor**, **18+ Age-Gate & Compliance**, and **Community Moderation**

---

## 2. Target Audiences

1. **Avid Web-Fiction & Fanfiction Readers**
   - Looking for serialized Original stories (Fantasy, Sci-Fi, Romance, LitRPG, Action, Mystery, etc.) and Fanfiction across fandoms.
   - Want bookmarks, reading history sync, chapter reactions, threaded comments + GIFs, and ad-free VIP options.
2. **Independent & Serialized Authors**
   - Want fast chapter publishing, `.txt` / `.md` bulk chapter importing, scheduled chapter releases, author notes, and live analytics (views, likes, word counts, followers).
   - Want to monetize **Original Fiction** via Fast Pass early access and reader tips without losing 30–50% to platform fees.
3. **Super-Readers & Patrons**
   - Happy to unlock early-access chapters with **Sparks** or gift Sparks directly to their favorite authors.

---

## 3. Core Reader Experience (`/browse`, `/story/[slug]`, `/library`, `/author/[username]`)

- **Discovery & Browse (`/browse`)**:
  - Filter by **Original Fiction** vs **Fanfiction**, genre, fandom tags, content rating (`General`, `Teen`, `Mature`, `Explicit 18+`), completion status (`Ongoing`, `Completed`, `Hiatus`), and **Favorite Authors**.
  - Homepage & Browse **Story Spotlight** featured carousel & hero promotions.
- **Rich Reading Experience (`/story/[slug]/[chapterSlug]`)**:
  - Distraction-free chapter reader with Top & Bottom **Author Notes**, chapter navigation, **Preview Mode**, and **Reading History** tracking.
  - **18+ Age Gate (`/story/[slug]/age-gate`)**: Explicit stories are gated behind an age-confirmation screen before viewing.
- **Community & Engagement**:
  - Chapter reactions/likes, threaded comments & replies, and **GIF comments** (`/api/gifs`).
  - **Public Author Profiles (`/author/[username]`)**: Bio, avatar, banner, social links (Website, X/Twitter, Discord, Patreon, Ko-fi), published stories list, **Follow Author** button, and direct **Gift Sparks** button.
- **Saved Library (`/library`)**:
  - Cloud-synced bookmarks and reading history across sessions.

---

## 4. Creator Studio & Publishing Tools (`/write`, `/my-stories`)

- **Story Creation Wizard (`/write/new`)**:
  - Direct cover upload, synopsis, genre/fandom/tags, classification (`Original` vs `Fanfiction`), and content rating (`General`, `Teen`, `Mature`, `Explicit 18+`).
- **Chapter Editor (`/write/chapter`)**:
  - Rich chapter writing, **Top & Bottom Author Notes**, draft/publish states, and **Scheduled Release Drops** (timed chapter unlocks).
  - **Paid / Fast Pass Chapter Controls**:
    - Chapter 1 is **always free/unlocked** for reader onboarding.
    - Creators can set Fast Pass unlock cost (minimum **25 Sparks**; `$0.25` face value) on Original chapters, with automatic timed public unlock (`fastpass-unlock` cron).
    - Published paid chapters enforce strict edit-lock rules to protect paying readers.
- **Smart Bulk Chapter Importer (`/write/bulk-import`)**:
  - Upload `.txt` or `.md` manuscripts and auto-split into chapters for rapid migration from other platforms.
- **Story Spotlight Promotions (`/write/promote`)**:
  - Authors (and Forge Plus / Forge Elite members using monthly Spotlight Credits) can promote stories into Homepage Hero & Spotlight Carousels.
- **Creator Dashboard (`/my-stories` & `/creator-earnings`)**:
  - Live metrics: total words, views, likes, chapters, Fast Pass unlocks, Sparks tips received, and Vault payout ledger.

---

## 5. Monetization, Sparks Economy & Payouts (`/premium`, `/creator-earnings`, `/withdraw-funds`)

### Virtual Currency: Sparks
- **Conversion Rate:** `100 Sparks = $1.00 USD` gross face value.
- **Sparks Packages (PayPal Checkout):**
  - **Starter Pack:** `100 Sparks` — `$0.99`
  - **Casual Pack:** `1,000 Sparks` — `$9.99`
  - **Popular Value:** `5,600 Sparks` (`5,000 + 600 bonus`) — `$49.99`
  - **Power Reader:** `9,200 Sparks` (`8,000 + 1,200 bonus`) — `$79.99`
  - **Patron Pack:** `17,800 Sparks` (`15,000 + 2,800 bonus`) — `$124.99`

### VIP Memberships (Recurring PayPal Subscriptions)
| Tier | Price / mo | Monthly Sparks | Spotlight Credits | Key Perks |
| :--- | :--- | :--- | :--- | :--- |
| **Reader** | `$4.99` | `600` (`400 + 200 bonus`) | `0` | Ad-free reading, synced library, reactions & GIF comments, Reader badge |
| **Supporter** | `$9.99` | `1,000` (`800 + 200 bonus`) | `0` | Ad-free, full Creator Studio access, unlimited stories & cover uploads |
| **Forge Plus** *(Featured)* | `$14.99` | `1,500` (`1,300 + 200 bonus`) | `1 / month` | Bulk `.txt/.md` importer, release scheduler, Fast Pass locking on Original fiction, live metrics |
| **Forge Elite** | `$20.99` | `2,300` (`1,900 + 400 bonus`) | `3 / month` | Full batch importer, 82% Creator Vault & PayPal payouts, priority spotlight credits |

### Creator Payouts & Split
- **Revenue Split:** **82% Creator Vault / 18% Platform Fee**
- **Minimum Payout Threshold:** **$50.00 USD** (`5,000 Sparks`)
- **Holding Vault:** `7–14 days` fraud/chargeback clearing window before withdrawal via **PayPal Payouts** (`/withdraw-funds`).

---

## 6. Legal, Compliance & Safety Guardrails

- **DMCA Safe Harbor (Fanfiction Hard-Lock):**
  - **Fanfiction** is strictly 100% free-to-read (Fast Pass / paywall locking is disabled on Fanfiction), while readers can still voluntarily tip/support creators via Sparks.
  - Dedicated `/dmca-policy`, `/content-policy`, `/terms-of-service`, and `/privacy-policy` pages.
- **18+ Explicit Content Rules:**
  - Mandatory Age Gate before accessing `EXPLICIT` works.
  - Original + 18+ stories support Paid/Tipping controls cleanly with merchant-safe labeling.
- **Moderation & Governance (`/admin`, `/moderation-appeals`):**
  - Staff moderation console for user warnings, comment mutes (temporary or Super-Admin-signed-off indefinite mutes), story reviews, DMCA/content reports, and an immutable audit log.
  - Users can view policy notices and submit **Formal Appeals** directly from their Account Hub.

---

## 7. User Account, Social & Retention Loops (`/account`, `/edit-profile`)

- **Left-Sidebar Account Hub (`/account`)**:
  - **Overview:** Profile stats, Sparks balance, published stories, Following preview, Recent Notifications preview, Quick Shortcuts.
  - **Following (`#following`):** Manage followed authors, jump to stories, or gift Sparks in one click.
  - **Notifications Inbox (`#notices`):** Categorized into **All**, **Sparks**, **Community** (new chapters, follows, comments), and **Policy** (warnings & formal appeal tracking).
  - **Creator & Library Hub (`#hub`)** & **Settings (`#settings`)**.
- **Live Edit Profile (`/edit-profile`)**:
  - Real-time preview of Display Name, `@username` (protected with a **1 change per 30 days** cooldown), Bio, Avatar & Banner upload/URL, Social links, and dynamic Membership Tier Badges.

---

## 8. Key Selling Points (USPs) for Marketing Campaigns

1. **"Keep 82% of What You Earn"** — Much higher creator payout share than typical serialized fiction apps.
2. **"Migrate Your Novel in Minutes"** — Smart `.txt / .md` Bulk Chapter Importer + Staggered Release Scheduler makes switching from Wattpad/RoyalRoad/AO3 effortless.
3. **"Built for Both Fanfic & Original Fiction"** — Safe Harbor compliance for Fanfiction + Fast Pass & Sparks monetization for Original works under one roof.
4. **"Reader-Friendly Micro-Monetization"** — Chapter 1 is always free, Fast Pass starts at just 25 Sparks (`$0.25`), and timed free unlocks mean non-paying readers aren't permanently locked out.
5. **"All-in-One Creator Identity"** — Custom author pages, follow notifications, direct Sparks tipping, and homepage Spotlight promos.
