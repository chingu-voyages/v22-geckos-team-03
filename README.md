# Serverless Chat

**Live App:** [serverless-chat-lovat.vercel.app](https://serverless-chat-lovat.vercel.app)  
**Chingu Voyage-22** · `v22-geckos-team-03` · [chingu.io](https://chingu.io/)

A real-time multi-channel team & community messaging workspace rebuilt with a **Precision Swiss Daylight Studio** aesthetic on **Next.js 16**, **Neon Serverless Postgres**, and **Drizzle ORM** — designed for zero-login-wall first paint and forever-alive **$0/month** scale-to-zero serverless hosting.

---

## Features

- **Zero Login Wall & Flexible Identity:** Opens directly into `#general` with an active guest handle, 1-click **Demo Persona Switcher**, customizable display name/status/presence, and full persistent **Sign Up / Sign In / Sign Out** backed by Postgres (`bcryptjs` + signed `HttpOnly` `jose` JWT cookies).
- **Multi-Channel Workspace:** Default channels (`#general`, `#ship-log`, `#design-crit`, `#watercooler`) plus a **Create Channel** modal with custom slug preview, topic, and icon selector.
- **Forever-Alive Real-Time Sync:** Optimistic client sending paired with **Smart Adaptive Incremental Cursor Polling** (`GET /api/channels/[id]/messages?after=<lastId>`) backed by a composite `(channel_id, id)` index:
  - Polls every **2.5s** while active
  - Backs off to **10s** after 60s idle
  - **Pauses completely** when `document.hidden === true` or idle >3 minutes so Neon Postgres scales cleanly to zero
  - Catches up immediately on `visibilitychange` or window focus
- **Split-Pane Threaded Replies:** Hover any message to open a deep-linkable (`?thread=<id>`) split-pane thread drawer with live reply counters and author monograms.
- **Emoji Reactions, Pins & Message Editing:** Hover quick-react bar (`👍 ❤️ 🚀 👀`), toggleable reaction pills, channel pins drawer, inline editing (`↑` Up Arrow to quick-edit your latest message), and own-message deletion.
- **Slash Commands & Rich Formatting:** Interactive `/poll` live-voting cards, syntax-formatted `/code` blocks with 1-click copy, `/shrug`, `/me`, Markdown inline code/bold/italic, `@mentions`, and clickable `#channel` links.
- **Global `⌘K` Command & Search Palette:** Fuzzy jump to channels and search messages across all channels and threads from anywhere.
- **Responsive Daylight UI:** 3-pane desktop layout (`1440px`) and smooth slide-over drawers on mobile (`390px`), crafted with crisp vector SVG branding and geometric monogram presence badges (zero external image hotlinks).

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js 16 (App Router) + React 19 + TypeScript 7 |
| **Styling** | Tailwind CSS v4 (`Space Grotesk`, `Inter`, `IBM Plex Mono`) + Lucide Icons |
| **Database** | Neon Serverless Postgres (`@neondatabase/serverless` HTTP driver) |
| **ORM & Validation** | Drizzle ORM + Drizzle Kit + Zod v4 |
| **Auth** | In-app Postgres credentials (`bcryptjs`) + signed `HttpOnly` cookies (`jose`) |
| **Hosting & CI/CD** | Vercel (`iad1`, Node 24.x) + GitHub Actions (`.github/workflows/deploy.yml`) |

---

## Local Development

### Prerequisites
- Node.js `24.x`
- `pnpm` `12.x`
- A Neon Postgres database (`DATABASE_URL` + `AUTH_SECRET`)

### Setup

```bash
# 1. Install dependencies
pnpm install

# 2. Pull environment variables from Vercel (or create .env.local with DATABASE_URL & AUTH_SECRET)
vercel env pull .env.local

# 3. Push the relational schema & composite indexes to Neon
pnpm db:push

# 4. Run the idempotent seed script
pnpm db:seed

# 5. Start the local dev server
pnpm dev
```

### Verification Commands

```bash
pnpm typecheck   # TypeScript 7 strict typecheck
pnpm build       # Production Next.js build (works without DATABASE_URL)
```

---

## Original Voyage-22 Geckos Team 03

Created originally during Chingu Voyage-22 by **[Adam Shaffer](https://github.com/GreatDeveloper66)**, **[Armchair Traveller](https://github.com/armchair-traveller)**, **[David](https://github.com/dmedford)**, and **Kevin F**, and modernized from Sapper/Fauna/Pusher/Netlify to Next.js 16 + Neon Postgres + Vercel.

## License

[MIT](./LICENSE.md)
