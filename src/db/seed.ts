import { config } from "dotenv";
config({ path: ".env.local" });
config();

import bcrypt from "bcryptjs";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "./index";
import {
  channels,
  chatUsers,
  messageReactions,
  messages,
  pollVotes,
  type MessageKind,
  type MessageMetadata,
  type PresenceStatus,
} from "./schema";

interface SeedUser {
  handle: string;
  displayName: string;
  roleTitle: string;
  email: string | null;
  avatarColor: string;
  statusEmoji: string;
  statusText: string;
  presence: PresenceStatus;
  isDemo: boolean;
  isGuest: boolean;
}

interface SeedChannel {
  slug: string;
  name: string;
  description: string;
  icon: string;
  creatorHandle: string;
  isDefault: boolean;
}

interface SeedMessage {
  seedKey: string;
  channelSlug: string;
  authorHandle: string;
  parentSeedKey?: string;
  body: string;
  kind: MessageKind;
  metadata?: MessageMetadata;
  isPinned?: boolean;
  minutesAgo: number;
  reactions?: Array<{ emoji: string; handles: string[] }>;
  pollVotes?: Array<{ handle: string; optionIndex: number }>;
}

const SEED_USERS: SeedUser[] = [
  {
    handle: "alex-kim",
    displayName: "Alex Kim",
    roleTitle: "Guest Visitor",
    email: null,
    avatarColor: "#1D4ED8",
    statusEmoji: "👋",
    statusText: "Exploring workspace",
    presence: "online",
    isDemo: true,
    isGuest: true,
  },
  {
    handle: "maya-lin",
    displayName: "Maya Lin",
    roleTitle: "Staff Frontend",
    email: "maya@serverless.chat",
    avatarColor: "#0F766E",
    statusEmoji: "⚡",
    statusText: "Polishing Swiss grid",
    presence: "online",
    isDemo: true,
    isGuest: false,
  },
  {
    handle: "devon-brooks",
    displayName: "Devon Brooks",
    roleTitle: "Systems Eng",
    email: "devon@serverless.chat",
    avatarColor: "#4338CA",
    statusEmoji: "🎧",
    statusText: "Benchmarking iad1",
    presence: "focus",
    isDemo: true,
    isGuest: false,
  },
  {
    handle: "priya-nair",
    displayName: "Priya Nair",
    roleTitle: "Product Designer",
    email: "priya@serverless.chat",
    avatarColor: "#BE185D",
    statusEmoji: "🎨",
    statusText: "Reviewing typography",
    presence: "online",
    isDemo: true,
    isGuest: false,
  },
  {
    handle: "samira-okafor",
    displayName: "Samira Okafor",
    roleTitle: "Backend Lead",
    email: "samira@serverless.chat",
    avatarColor: "#B45309",
    statusEmoji: "🗄️",
    statusText: "Tuning Neon cursors",
    presence: "online",
    isDemo: true,
    isGuest: false,
  },
  {
    handle: "theo-park",
    displayName: "Theo Park",
    roleTitle: "QA & Automation",
    email: "theo@serverless.chat",
    avatarColor: "#334155",
    statusEmoji: "☕",
    statusText: "Grabbing espresso",
    presence: "away",
    isDemo: true,
    isGuest: false,
  },
];

const SEED_CHANNELS: SeedChannel[] = [
  {
    slug: "general",
    name: "general",
    description: "Team announcements, daily check-ins, and live demos",
    icon: "hash",
    creatorHandle: "maya-lin",
    isDefault: true,
  },
  {
    slug: "ship-log",
    name: "ship-log",
    description: "Fresh releases, PR wins, and benchmarks",
    icon: "rocket",
    creatorHandle: "samira-okafor",
    isDefault: true,
  },
  {
    slug: "design-crit",
    name: "design-crit",
    description: "Typography, micro-interactions, and layout polish",
    icon: "palette",
    creatorHandle: "priya-nair",
    isDefault: true,
  },
  {
    slug: "watercooler",
    name: "watercooler",
    description: "Off-topic banter, music recs, and weekend plans",
    icon: "coffee",
    creatorHandle: "theo-park",
    isDefault: true,
  },
];

const SEED_MESSAGES: SeedMessage[] = [
  // ======================== #general (8 top-level + 2 threads of 3 replies each) ========================
  {
    seedKey: "gen-1-welcome",
    channelSlug: "general",
    authorHandle: "maya-lin",
    body: "Welcome to **Serverless Chat v2** — our precision Swiss workspace running on Next.js 16 + Neon Postgres in `iad1`. Try `/poll`, `/code`, `/shrug`, hover any message for threads & reactions, or press `⌘K` to jump across channels!",
    kind: "text",
    isPinned: true,
    minutesAgo: 260,
    reactions: [
      { emoji: "🚀", handles: ["devon-brooks", "priya-nair", "samira-okafor"] },
      { emoji: "❤️", handles: ["priya-nair", "theo-park"] },
    ],
  },
  {
    seedKey: "gen-2-cursor-sync",
    channelSlug: "general",
    authorHandle: "samira-okafor",
    body: "Adaptive incremental cursor polling is live! Active tabs sync every `2.5s` via `(channel_id, id)` index scans, back off to `10s` after a minute idle, and pause cleanly when a tab is hidden so Neon scales straight to zero.",
    kind: "text",
    minutesAgo: 215,
    reactions: [
      { emoji: "👍", handles: ["maya-lin", "devon-brooks", "theo-park"] },
      { emoji: "👀", handles: ["priya-nair"] },
    ],
  },
  {
    seedKey: "gen-2-reply-1",
    channelSlug: "general",
    authorHandle: "devon-brooks",
    parentSeedKey: "gen-2-cursor-sync",
    body: "Verified p95 query time at `11ms` warm over `neon-http` with zero TCP connection pool overhead. Even multi-tab reactions sync in a single round trip.",
    kind: "text",
    minutesAgo: 208,
    reactions: [{ emoji: "🚀", handles: ["samira-okafor"] }],
  },
  {
    seedKey: "gen-2-reply-2",
    channelSlug: "general",
    authorHandle: "theo-park",
    parentSeedKey: "gen-2-cursor-sync",
    body: "Tested switching tabs away for 4 minutes and coming back — `visibilitychange` fired an immediate catch-up fetch and pulled every missed reply cleanly.",
    kind: "text",
    minutesAgo: 199,
  },
  {
    seedKey: "gen-2-reply-3",
    channelSlug: "general",
    authorHandle: "samira-okafor",
    parentSeedKey: "gen-2-cursor-sync",
    body: "Love to hear it. Zero expiring third-party WebSocket tokens and $0 monthly compute footprint at rest.",
    kind: "text",
    minutesAgo: 194,
    reactions: [{ emoji: "❤️", handles: ["maya-lin", "theo-park"] }],
  },
  {
    seedKey: "gen-3-design-note",
    channelSlug: "general",
    authorHandle: "priya-nair",
    body: "Quick heads up: I dropped the updated Daylight Studio spacing notes in #design-crit. Would love eyes on the split-pane thread drawer contrast before we lock v2.4.",
    kind: "text",
    minutesAgo: 165,
    reactions: [{ emoji: "👀", handles: ["maya-lin", "devon-brooks"] }],
  },
  {
    seedKey: "gen-4-deploy-poll",
    channelSlug: "general",
    authorHandle: "maya-lin",
    body: "Preferred deploy day for v2.4?",
    kind: "poll",
    metadata: {
      question: "Preferred deploy day for v2.4?",
      options: [
        "Tuesday morning (10:00 ET)",
        "Wednesday midday (13:00 ET)",
        "Thursday early (09:30 ET)",
        "Ship right now 🚀",
      ],
    },
    minutesAgo: 140,
    pollVotes: [
      { handle: "maya-lin", optionIndex: 0 },
      { handle: "samira-okafor", optionIndex: 0 },
      { handle: "devon-brooks", optionIndex: 3 },
      { handle: "priya-nair", optionIndex: 1 },
      { handle: "theo-park", optionIndex: 0 },
    ],
    reactions: [{ emoji: "👍", handles: ["samira-okafor", "priya-nair"] }],
  },
  {
    seedKey: "gen-5-bench-link",
    channelSlug: "general",
    authorHandle: "devon-brooks",
    body: "Posted the full cold-start & incremental delta benchmark snippet in #ship-log. Spoiler: moving from Fauna + Pusher to Neon HTTP cut our cold-path failure modes to zero.",
    kind: "text",
    minutesAgo: 98,
    reactions: [{ emoji: "🚀", handles: ["maya-lin", "samira-okafor"] }],
  },
  {
    seedKey: "gen-6-persona-tip",
    channelSlug: "general",
    authorHandle: "priya-nair",
    body: "You can test multi-user replies right now without creating a separate browser profile — click the identity card in the bottom-left sidebar to switch between team personas or register a persistent account.",
    kind: "text",
    minutesAgo: 72,
    reactions: [{ emoji: "👍", handles: ["theo-park"] }],
  },
  {
    seedKey: "gen-7-qa-thread",
    channelSlug: "general",
    authorHandle: "theo-park",
    body: "Running the pre-release QA checklist across desktop (`1440px`) and mobile (`390px`) right now. Any edge cases anyone wants added to the smoke pass?",
    kind: "text",
    minutesAgo: 46,
    reactions: [{ emoji: "👀", handles: ["maya-lin", "samira-okafor"] }],
  },
  {
    seedKey: "gen-7-reply-1",
    channelSlug: "general",
    authorHandle: "maya-lin",
    parentSeedKey: "gen-7-qa-thread",
    body: "Check pressing `↑` (Up Arrow) in an empty composer to quick-edit your last message, and `Escape` to close the thread pane smoothly.",
    kind: "text",
    minutesAgo: 41,
  },
  {
    seedKey: "gen-7-reply-2",
    channelSlug: "general",
    authorHandle: "priya-nair",
    parentSeedKey: "gen-7-qa-thread",
    body: "Also double-check mobile drawer slide-over on `390px` so the composer stays pinned cleanly above the safe viewport edge.",
    kind: "text",
    minutesAgo: 35,
  },
  {
    seedKey: "gen-7-reply-3",
    channelSlug: "general",
    authorHandle: "theo-park",
    parentSeedKey: "gen-7-qa-thread",
    body: "Added both to the verification script! Keyboard shortcuts and mobile drawer both look razor sharp.",
    kind: "text",
    minutesAgo: 28,
    reactions: [{ emoji: "🎉", handles: ["maya-lin", "priya-nair"] }],
  },
  {
    seedKey: "gen-8-ready",
    channelSlug: "general",
    authorHandle: "samira-okafor",
    body: "All database migrations and `(channel_id, id)` composite indexes are green in production. Jump in, post a message, or spin up a `/poll` — everything persists across reloads!",
    kind: "text",
    minutesAgo: 12,
    reactions: [
      { emoji: "🚀", handles: ["maya-lin", "devon-brooks", "priya-nair"] },
    ],
  },

  // ======================== #ship-log (5 top-level + 1 code snippet + 1 thread) ========================
  {
    seedKey: "ship-1-release",
    channelSlug: "ship-log",
    authorHandle: "samira-okafor",
    body: "**v2.4.0-rc1 deployed to `iad1`** — Replaced legacy Netlify Functions + FaunaDB + Pusher with stateless Next.js 16 Route Handlers and Drizzle ORM over `@neondatabase/serverless` HTTP.",
    kind: "text",
    isPinned: true,
    minutesAgo: 320,
    reactions: [
      { emoji: "🚀", handles: ["maya-lin", "devon-brooks", "priya-nair", "theo-park"] },
    ],
  },
  {
    seedKey: "ship-2-code-benchmark",
    channelSlug: "ship-log",
    authorHandle: "devon-brooks",
    body: `// Zero-cold-start Neon HTTP incremental cursor fetch (iad1 -> iad1)
export async function fetchDelta(channelId: number, afterId: number) {
  const start = performance.now();
  const rows = await db
    .select()
    .from(messages)
    .where(and(eq(messages.channelId, channelId), gt(messages.id, afterId)))
    .orderBy(asc(messages.id))
    .limit(100);

  // p50: 7.4ms | p95: 11.2ms | idle compute after 5m: 0.00 CU
  return { rows, elapsedMs: +(performance.now() - start).toFixed(1) };
}`,
    kind: "code",
    metadata: {
      language: "typescript",
      filename: "cursor-benchmark.ts",
    },
    minutesAgo: 245,
    reactions: [
      { emoji: "🔥", handles: ["samira-okafor", "maya-lin"] },
      { emoji: "👀", handles: ["theo-park"] },
    ],
  },
  {
    seedKey: "ship-2-reply-1",
    channelSlug: "ship-log",
    authorHandle: "maya-lin",
    parentSeedKey: "ship-2-code-benchmark",
    body: "7.4ms median over HTTP fetch with zero connection-pool timeouts is wild. And pausing polling when `document.hidden === true` keeps our Neon free-tier budget practically untouched.",
    kind: "text",
    minutesAgo: 230,
  },
  {
    seedKey: "ship-2-reply-2",
    channelSlug: "ship-log",
    authorHandle: "devon-brooks",
    parentSeedKey: "ship-2-code-benchmark",
    body: "Exactly — best of both worlds: snappy live collaboration when someone is actively chatting, and true scale-to-zero forever-alive hosting overnight.",
    kind: "text",
    minutesAgo: 222,
  },
  {
    seedKey: "ship-3-slash-parser",
    channelSlug: "ship-log",
    authorHandle: "maya-lin",
    body: "Shipped the inline **Slash Command Palette** (`/poll`, `/code`, `/shrug`, `/me`) with arrow-key selection and `Tab` completion right inside the composer.",
    kind: "text",
    minutesAgo: 155,
    reactions: [{ emoji: "🎉", handles: ["priya-nair", "theo-park"] }],
  },
  {
    seedKey: "ship-4-cmdk",
    channelSlug: "ship-log",
    authorHandle: "maya-lin",
    body: "Added full-text **`⌘K` Global Search** across channels, authors, and thread messages. Clicking any result deep-links straight to `/c/[slug]` (and opens the thread drawer automatically if it's a thread reply!).",
    kind: "text",
    minutesAgo: 90,
    reactions: [{ emoji: "❤️", handles: ["priya-nair", "samira-okafor"] }],
  },
  {
    seedKey: "ship-5-auth",
    channelSlug: "ship-log",
    authorHandle: "samira-okafor",
    body: "Zero-vendor authentication shipped: `bcryptjs` password hashing + `jose` HS256 `HttpOnly` session cookies backed directly by Postgres. Instant guest mode on first paint, 1-click persona switching, or full Sign Up / Log In.",
    kind: "text",
    minutesAgo: 38,
    reactions: [{ emoji: "👍", handles: ["devon-brooks", "theo-park"] }],
  },

  // ======================== #design-crit (4 top-level + thread of 3 replies) ========================
  {
    seedKey: "design-1-swiss-grid",
    channelSlug: "design-crit",
    authorHandle: "priya-nair",
    body: "Sharing the **Precision Swiss Daylight Studio** palette check: `#F2F4F7` rail, `#FFFFFF` pure message canvas, `#111827` deep ink, `#1D4ED8` Signal Cobalt accents, and `#10B981` Live Emerald presence. How does the message vertical rhythm feel?",
    kind: "text",
    isPinned: true,
    minutesAgo: 290,
    reactions: [
      { emoji: "❤️", handles: ["maya-lin", "devon-brooks", "samira-okafor"] },
    ],
  },
  {
    seedKey: "design-1-reply-1",
    channelSlug: "design-crit",
    authorHandle: "maya-lin",
    parentSeedKey: "design-1-swiss-grid",
    body: "Grouping consecutive messages within 5 minutes on a tight `4px` stack while keeping `16px` breathing room between distinct speakers makes scanning effortless.",
    kind: "text",
    minutesAgo: 281,
  },
  {
    seedKey: "design-1-reply-2",
    channelSlug: "design-crit",
    authorHandle: "priya-nair",
    parentSeedKey: "design-1-swiss-grid",
    body: "Agreed! Putting the `IBM Plex Mono` timestamp in the `44px` left gutter on hover keeps the baseline razor aligned with Space Grotesk channel headers.",
    kind: "text",
    minutesAgo: 274,
  },
  {
    seedKey: "design-1-reply-3",
    channelSlug: "design-crit",
    authorHandle: "devon-brooks",
    parentSeedKey: "design-1-swiss-grid",
    body: "Big fan of zero external avatar images too — the rounded geometric monogram badges look cleaner than random stock photos and never flash broken links.",
    kind: "text",
    minutesAgo: 266,
    reactions: [{ emoji: "👍", handles: ["priya-nair", "maya-lin"] }],
  },
  {
    seedKey: "design-2-typography",
    channelSlug: "design-crit",
    authorHandle: "priya-nair",
    body: "Typography pairing locked: **Space Grotesk** (`-0.02em` tracking) for workspace & channel headings, **Inter** (`15px / 1.55`) for long-form message comfort, and **IBM Plex Mono** (`tabular-nums`) for timestamps, poll percentages, and code blocks.",
    kind: "text",
    minutesAgo: 180,
    reactions: [{ emoji: "👍", handles: ["maya-lin"] }],
  },
  {
    seedKey: "design-3-hover-bar",
    channelSlug: "design-crit",
    authorHandle: "maya-lin",
    body: "Elevated the message hover toolbar (`👍 ❤️ 🚀 👀` + Thread + Pin + Edit/Delete) with a crisp 1px `#E5E7EB` hairline border and soft daylight shadow so it never feels heavy.",
    kind: "text",
    minutesAgo: 112,
    reactions: [{ emoji: "🚀", handles: ["priya-nair"] }],
  },
  {
    seedKey: "design-4-poll-bars",
    channelSlug: "design-crit",
    authorHandle: "priya-nair",
    body: "Love how the `/poll` option cards animate a soft `#EFF6FF` cobalt fill bar proportionally behind each choice label — readable at a glance without clutter.",
    kind: "text",
    minutesAgo: 54,
    reactions: [{ emoji: "❤️", handles: ["maya-lin", "samira-okafor"] }],
  },

  // ======================== #watercooler (4 top-level messages) ========================
  {
    seedKey: "cool-1-coffee",
    channelSlug: "watercooler",
    authorHandle: "theo-park",
    body: "Dialed in a washed Ethiopian single-origin on the V60 this morning — peach tea & jasmine notes came right through. Anyone else experimenting with lower bloom temps (`93°C`)?",
    kind: "text",
    minutesAgo: 310,
    reactions: [
      { emoji: "❤️", handles: ["priya-nair", "maya-lin"] },
      { emoji: "👀", handles: ["devon-brooks"] },
    ],
  },
  {
    seedKey: "cool-2-playlist",
    channelSlug: "watercooler",
    authorHandle: "devon-brooks",
    body: "Drop your best deep-focus ambient / synth albums for debugging race conditions. I've had Nils Frahm's *All Melody* on loop all week.",
    kind: "text",
    minutesAgo: 205,
    reactions: [{ emoji: "🔥", handles: ["maya-lin", "theo-park"] }],
  },
  {
    seedKey: "cool-3-geckos",
    channelSlug: "watercooler",
    authorHandle: "samira-okafor",
    body: "Shoutout to the original Chingu Voyage-22 Geckos Team 03 crew who kicked off **Serverless Chat**! Wild seeing how clean modern serverless Postgres + Next.js has gotten since the Sapper + Fauna days.",
    kind: "text",
    minutesAgo: 120,
    reactions: [
      { emoji: "🎉", handles: ["maya-lin", "devon-brooks", "priya-nair", "theo-park"] },
    ],
  },
  {
    seedKey: "cool-4-weekend",
    channelSlug: "watercooler",
    authorHandle: "priya-nair",
    body: "Planning a Saturday bike ride along the waterfront trail if the daylight holds out — promise not to bring any Figma spacing rulers along ¯\\_(ツ)_/¯",
    kind: "text",
    minutesAgo: 32,
    reactions: [{ emoji: "👍", handles: ["maya-lin", "samira-okafor", "theo-park"] }],
  },
];

export async function seedDatabase() {
  const db = getDb();
  const demoPasswordHash = await bcrypt.hash("serverless-demo-2026", 10);

  // 1. Seed users idempotently by handle
  const userIdByHandle = new Map<string, number>();
  for (const u of SEED_USERS) {
    await db
      .insert(chatUsers)
      .values({
        handle: u.handle,
        displayName: u.displayName,
        roleTitle: u.roleTitle,
        email: u.email,
        passwordHash: u.isGuest ? null : demoPasswordHash,
        avatarColor: u.avatarColor,
        statusEmoji: u.statusEmoji,
        statusText: u.statusText,
        presence: u.presence,
        isDemo: u.isDemo,
        isGuest: u.isGuest,
      })
      .onConflictDoNothing({ target: chatUsers.handle });

    const existing = await db
      .select({ id: chatUsers.id })
      .from(chatUsers)
      .where(eq(chatUsers.handle, u.handle))
      .limit(1);

    if (existing[0]) {
      userIdByHandle.set(u.handle, existing[0].id);
    }
  }

  // 2. Seed channels idempotently by slug
  const channelIdBySlug = new Map<string, number>();
  for (const ch of SEED_CHANNELS) {
    const creatorId = userIdByHandle.get(ch.creatorHandle) ?? null;
    await db
      .insert(channels)
      .values({
        slug: ch.slug,
        name: ch.name,
        description: ch.description,
        icon: ch.icon,
        createdBy: creatorId,
        isDefault: ch.isDefault,
      })
      .onConflictDoNothing({ target: channels.slug });

    const existing = await db
      .select({ id: channels.id })
      .from(channels)
      .where(eq(channels.slug, ch.slug))
      .limit(1);

    if (existing[0]) {
      channelIdBySlug.set(ch.slug, existing[0].id);
    }
  }

  // 3. Seed messages idempotently using metadata_json->>'seedKey'
  const messageIdBySeedKey = new Map<string, number>();
  const now = Date.now();

  for (const m of SEED_MESSAGES) {
    const channelId = channelIdBySlug.get(m.channelSlug);
    const authorId = userIdByHandle.get(m.authorHandle);
    if (!channelId || !authorId) continue;

    const parentId = m.parentSeedKey
      ? (messageIdBySeedKey.get(m.parentSeedKey) ?? null)
      : null;

    const existing = await db
      .select({ id: messages.id })
      .from(messages)
      .where(
        and(
          eq(messages.channelId, channelId),
          sql`${messages.metadataJson}->>'seedKey' = ${m.seedKey}`
        )
      )
      .limit(1);

    let messageId: number;
    if (existing[0]) {
      messageId = existing[0].id;
    } else {
      const ts = new Date(now - m.minutesAgo * 60_000);
      const inserted = await db
        .insert(messages)
        .values({
          channelId,
          authorId,
          parentId,
          body: m.body,
          kind: m.kind,
          metadataJson: {
            ...(m.metadata ?? {}),
            seedKey: m.seedKey,
          },
          isPinned: m.isPinned ?? false,
          createdAt: ts,
          updatedAt: ts,
        })
        .returning({ id: messages.id });

      messageId = inserted[0].id;
    }

    messageIdBySeedKey.set(m.seedKey, messageId);

    // 4. Seed reactions idempotently
    if (m.reactions) {
      for (const group of m.reactions) {
        for (const handle of group.handles) {
          const uid = userIdByHandle.get(handle);
          if (!uid) continue;
          await db
            .insert(messageReactions)
            .values({
              messageId,
              userId: uid,
              emoji: group.emoji,
            })
            .onConflictDoNothing({
              target: [
                messageReactions.messageId,
                messageReactions.userId,
                messageReactions.emoji,
              ],
            });
        }
      }
    }

    // 5. Seed poll votes idempotently
    if (m.pollVotes) {
      for (const vote of m.pollVotes) {
        const uid = userIdByHandle.get(vote.handle);
        if (!uid) continue;
        await db
          .insert(pollVotes)
          .values({
            messageId,
            userId: uid,
            optionIndex: vote.optionIndex,
          })
          .onConflictDoNothing({
            target: [pollVotes.messageId, pollVotes.userId],
          });
      }
    }
  }

  // Return verified row counts
  const [userCount, channelCount, messageCount, reactionCount, voteCount] =
    await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(chatUsers),
      db.select({ count: sql<number>`count(*)::int` }).from(channels),
      db.select({ count: sql<number>`count(*)::int` }).from(messages),
      db.select({ count: sql<number>`count(*)::int` }).from(messageReactions),
      db.select({ count: sql<number>`count(*)::int` }).from(pollVotes),
    ]);

  return {
    users: userCount[0]?.count ?? 0,
    channels: channelCount[0]?.count ?? 0,
    messages: messageCount[0]?.count ?? 0,
    reactions: reactionCount[0]?.count ?? 0,
    pollVotes: voteCount[0]?.count ?? 0,
  };
}

// Run when invoked directly via `pnpm db:seed` / `tsx src/db/seed.ts`
const isDirectRun =
  typeof process !== "undefined" &&
  process.argv[1] &&
  (process.argv[1].endsWith("seed.ts") || process.argv[1].endsWith("seed.js"));

if (isDirectRun) {
  seedDatabase()
    .then((counts) => {
      console.log("Seeded Serverless Chat database idempotently:", counts);
      process.exit(0);
    })
    .catch((err) => {
      console.error("Failed to seed database:", err);
      process.exit(1);
    });
}
