import { and, asc, desc, eq, gt, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  channels,
  chatUsers,
  messageReactions,
  messages,
  pollVotes,
  type ChannelRow,
  type ChatUserRow,
  type MessageRow,
} from "@/db/schema";
import { toPublicUser } from "@/lib/auth";
import type {
  ChannelSummary,
  ChatMessageDTO,
  PollSummary,
  PublicUser,
  ReactionSummary,
  ReplyAuthorBadge,
  SearchMessageHit,
  WorkspaceBootstrapData,
} from "@/lib/types";

export async function getChannelByIdOrSlug(
  idOrSlug: string
): Promise<ChannelRow | null> {
  const db = getDb();
  const trimmed = idOrSlug.trim();
  if (!trimmed) return null;

  if (/^\d+$/.test(trimmed)) {
    const numericId = Number(trimmed);
    const byId = await db
      .select()
      .from(channels)
      .where(eq(channels.id, numericId))
      .limit(1);
    if (byId[0]) return byId[0];
  }

  const bySlug = await db
    .select()
    .from(channels)
    .where(eq(channels.slug, trimmed.toLowerCase()))
    .limit(1);
  return bySlug[0] ?? null;
}

export async function listChannelSummaries(): Promise<ChannelSummary[]> {
  const db = getDb();
  const [channelRows, statsRows] = await Promise.all([
    db
      .select()
      .from(channels)
      .orderBy(desc(channels.isDefault), asc(channels.id)),
    db
      .select({
        channelId: messages.channelId,
        messageCount: sql<number>`count(*)::int`,
        latestMessageAt: sql<string | null>`max(${messages.createdAt})::text`,
      })
      .from(messages)
      .where(isNull(messages.parentId))
      .groupBy(messages.channelId),
  ]);

  const statsMap = new Map(
    statsRows.map((row) => [
      row.channelId,
      {
        messageCount: Number(row.messageCount ?? 0),
        latestMessageAt: row.latestMessageAt
          ? new Date(row.latestMessageAt).toISOString()
          : null,
      },
    ])
  );

  return channelRows.map((ch) => {
    const stat = statsMap.get(ch.id);
    return {
      id: ch.id,
      slug: ch.slug,
      name: ch.name,
      description: ch.description,
      icon: ch.icon,
      isDefault: ch.isDefault,
      messageCount: stat?.messageCount ?? 0,
      latestMessageAt: stat?.latestMessageAt ?? null,
      createdAt: ch.createdAt.toISOString(),
    };
  });
}

export async function listRosterUsers(): Promise<PublicUser[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(chatUsers)
    .orderBy(desc(chatUsers.isDemo), asc(chatUsers.id));
  return rows.map(toPublicUser);
}

export async function hydrateMessages(
  rows: MessageRow[],
  viewerUserId: number,
  channelSlug?: string
): Promise<ChatMessageDTO[]> {
  if (rows.length === 0) return [];

  const db = getDb();
  const msgIds = rows.map((r) => r.id);
  const authorIds = Array.from(new Set(rows.map((r) => r.authorId)));
  const pollMsgIds = rows.filter((r) => r.kind === "poll").map((r) => r.id);
  const topLevelIds = rows.filter((r) => r.parentId === null).map((r) => r.id);

  const [authorRows, reactionRows, voteRows, replyRows] = await Promise.all([
    db.select().from(chatUsers).where(inArray(chatUsers.id, authorIds)),
    db
      .select({
        messageId: messageReactions.messageId,
        userId: messageReactions.userId,
        emoji: messageReactions.emoji,
        displayName: chatUsers.displayName,
      })
      .from(messageReactions)
      .innerJoin(chatUsers, eq(messageReactions.userId, chatUsers.id))
      .where(inArray(messageReactions.messageId, msgIds))
      .orderBy(asc(messageReactions.createdAt)),
    pollMsgIds.length > 0
      ? db
          .select()
          .from(pollVotes)
          .where(inArray(pollVotes.messageId, pollMsgIds))
      : Promise.resolve([]),
    topLevelIds.length > 0
      ? db
          .select({
            parentId: messages.parentId,
            createdAt: messages.createdAt,
            authorId: chatUsers.id,
            authorName: chatUsers.displayName,
            authorColor: chatUsers.avatarColor,
          })
          .from(messages)
          .innerJoin(chatUsers, eq(messages.authorId, chatUsers.id))
          .where(inArray(messages.parentId, topLevelIds))
          .orderBy(asc(messages.createdAt))
      : Promise.resolve([]),
  ]);

  const authorMap = new Map<number, PublicUser>(
    authorRows.map((u) => [u.id, toPublicUser(u)])
  );

  // Group reactions by messageId -> emoji
  const reactionsByMessage = new Map<number, ReactionSummary[]>();
  const groupedReactions = new Map<
    number,
    Map<string, { count: number; reactedByMe: boolean; userNames: string[] }>
  >();

  for (const r of reactionRows) {
    let emojiMap = groupedReactions.get(r.messageId);
    if (!emojiMap) {
      emojiMap = new Map();
      groupedReactions.set(r.messageId, emojiMap);
    }
    const existing = emojiMap.get(r.emoji) ?? {
      count: 0,
      reactedByMe: false,
      userNames: [],
    };
    existing.count += 1;
    if (r.userId === viewerUserId) existing.reactedByMe = true;
    existing.userNames.push(r.displayName);
    emojiMap.set(r.emoji, existing);
  }

  for (const [msgId, emojiMap] of groupedReactions.entries()) {
    reactionsByMessage.set(
      msgId,
      Array.from(emojiMap.entries()).map(([emoji, info]) => ({
        emoji,
        count: info.count,
        reactedByMe: info.reactedByMe,
        userNames: info.userNames,
      }))
    );
  }

  // Group poll votes by messageId
  const votesByMessage = new Map<
    number,
    Array<{ userId: number; optionIndex: number }>
  >();
  for (const v of voteRows) {
    const arr = votesByMessage.get(v.messageId) ?? [];
    arr.push({ userId: v.userId, optionIndex: v.optionIndex });
    votesByMessage.set(v.messageId, arr);
  }

  // Group thread replies summary by parentId
  const repliesByParent = new Map<
    number,
    {
      count: number;
      latestReplyAt: string | null;
      authors: ReplyAuthorBadge[];
    }
  >();
  for (const rep of replyRows) {
    if (rep.parentId === null) continue;
    const entry = repliesByParent.get(rep.parentId) ?? {
      count: 0,
      latestReplyAt: null,
      authors: [],
    };
    entry.count += 1;
    entry.latestReplyAt = rep.createdAt.toISOString();
    if (!entry.authors.some((a) => a.id === rep.authorId) && entry.authors.length < 4) {
      entry.authors.push({
        id: rep.authorId,
        displayName: rep.authorName,
        avatarColor: rep.authorColor,
      });
    }
    repliesByParent.set(rep.parentId, entry);
  }

  const fallbackAuthor: PublicUser = {
    id: 0,
    handle: "unknown",
    displayName: "Workspace Member",
    roleTitle: "Member",
    avatarColor: "#475569",
    statusEmoji: "💬",
    statusText: "Available",
    presence: "online",
    isDemo: false,
    isGuest: true,
    lastSeenAt: new Date().toISOString(),
  };

  return rows.map((row) => {
    let poll: PollSummary | null = null;
    if (row.kind === "poll" && row.metadataJson?.options) {
      const options = row.metadataJson.options;
      const votes = votesByMessage.get(row.id) ?? [];
      const totalVotes = votes.length;
      const myVote = votes.find((v) => v.userId === viewerUserId);
      const myOptionIndex = myVote ? myVote.optionIndex : null;

      poll = {
        question: row.metadataJson.question || row.body,
        totalVotes,
        myOptionIndex,
        options: options.map((label, index) => {
          const count = votes.filter((v) => v.optionIndex === index).length;
          const percentage =
            totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
          return {
            index,
            label,
            votes: count,
            percentage,
            votedByMe: myOptionIndex === index,
          };
        }),
      };
    }

    const replyInfo = repliesByParent.get(row.id);

    return {
      id: row.id,
      channelId: row.channelId,
      channelSlug,
      parentId: row.parentId,
      body: row.body,
      kind: row.kind,
      metadata: row.metadataJson ?? null,
      isPinned: row.isPinned,
      editedAt: row.editedAt ? row.editedAt.toISOString() : null,
      updatedAt: row.updatedAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
      author: authorMap.get(row.authorId) ?? fallbackAuthor,
      reactions: reactionsByMessage.get(row.id) ?? [],
      poll,
      replyCount: replyInfo?.count ?? 0,
      latestReplyAt: replyInfo?.latestReplyAt ?? null,
      replyAuthors: replyInfo?.authors ?? [],
    };
  });
}

export async function getChannelMessagesFull(
  channel: ChannelRow,
  viewerUserId: number
): Promise<{
  messages: ChatMessageDTO[];
  latestId: number;
  syncCursor: string;
}> {
  const db = getDb();
  const rows = await db
    .select()
    .from(messages)
    .where(and(eq(messages.channelId, channel.id), isNull(messages.parentId)))
    .orderBy(asc(messages.id))
    .limit(200);

  const hydrated = await hydrateMessages(rows, viewerUserId, channel.slug);
  const latestId = rows.length > 0 ? rows[rows.length - 1].id : 0;
  let maxUpdatedMs = 0;
  for (const r of rows) {
    const ms = r.updatedAt.getTime();
    if (ms > maxUpdatedMs) maxUpdatedMs = ms;
  }
  const syncCursor =
    maxUpdatedMs > 0 ? new Date(maxUpdatedMs).toISOString() : new Date(0).toISOString();

  return {
    messages: hydrated,
    latestId,
    syncCursor,
  };
}

export async function getChannelMessagesIncremental(params: {
  channel: ChannelRow;
  viewerUserId: number;
  afterId: number;
  sinceIso?: string | null;
  threadId?: number | null;
  threadAfterId?: number;
}) {
  const db = getDb();
  const { channel, viewerUserId, afterId, sinceIso, threadId, threadAfterId = 0 } =
    params;

  const sinceDate =
    sinceIso && !Number.isNaN(Date.parse(sinceIso)) ? new Date(sinceIso) : null;

  const [newRows, updatedRows, idRows, threadNewRows, threadUpdatedRows, channelList, roster] =
    await Promise.all([
      // Fast indexed cursor scan on (channel_id, id)
      db
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.channelId, channel.id),
            isNull(messages.parentId),
            gt(messages.id, afterId)
          )
        )
        .orderBy(asc(messages.id))
        .limit(100),
      // Small delta scan for edits, pins, reactions, poll votes, or thread count bumps
      sinceDate
        ? db
            .select()
            .from(messages)
            .where(
              and(
                eq(messages.channelId, channel.id),
                isNull(messages.parentId),
                gt(messages.updatedAt, sinceDate)
              )
            )
            .orderBy(asc(messages.id))
            .limit(100)
        : Promise.resolve([]),
      // Compact ID set so cross-tab deletes reflect cleanly
      db
        .select({ id: messages.id })
        .from(messages)
        .where(and(eq(messages.channelId, channel.id), isNull(messages.parentId)))
        .orderBy(asc(messages.id)),
      // Optional open thread incremental replies
      threadId
        ? db
            .select()
            .from(messages)
            .where(
              and(eq(messages.parentId, threadId), gt(messages.id, threadAfterId))
            )
            .orderBy(asc(messages.id))
            .limit(100)
        : Promise.resolve([]),
      threadId && sinceDate
        ? db
            .select()
            .from(messages)
            .where(
              and(
                eq(messages.parentId, threadId),
                gt(messages.updatedAt, sinceDate)
              )
            )
            .orderBy(asc(messages.id))
            .limit(100)
        : Promise.resolve([]),
      listChannelSummaries(),
      listRosterUsers(),
    ]);

  // Deduplicate new + updated top-level rows before hydration
  const mergedMap = new Map<number, MessageRow>();
  for (const r of newRows) mergedMap.set(r.id, r);
  for (const r of updatedRows) mergedMap.set(r.id, r);
  const mergedTop = Array.from(mergedMap.values()).sort((a, b) => a.id - b.id);

  const threadMap = new Map<number, MessageRow>();
  for (const r of threadNewRows) threadMap.set(r.id, r);
  for (const r of threadUpdatedRows) threadMap.set(r.id, r);
  const mergedThread = Array.from(threadMap.values()).sort((a, b) => a.id - b.id);

  const [hydratedTop, hydratedThread] = await Promise.all([
    hydrateMessages(mergedTop, viewerUserId, channel.slug),
    hydrateMessages(mergedThread, viewerUserId, channel.slug),
  ]);

  let latestId = afterId;
  for (const row of idRows) {
    if (row.id > latestId) latestId = row.id;
  }

  let maxUpdatedMs = sinceDate ? sinceDate.getTime() : 0;
  for (const r of [...mergedTop, ...mergedThread]) {
    const ms = r.updatedAt.getTime();
    if (ms > maxUpdatedMs) maxUpdatedMs = ms;
  }

  return {
    channelId: channel.id,
    channelSlug: channel.slug,
    messages: hydratedTop,
    existingIds: idRows.map((r) => r.id),
    threadMessages: hydratedThread,
    latestId,
    syncCursor:
      maxUpdatedMs > 0
        ? new Date(maxUpdatedMs).toISOString()
        : new Date().toISOString(),
    channels: channelList,
    roster,
  };
}

export async function getThreadData(
  parentMessageId: number,
  viewerUserId: number
): Promise<{
  parent: ChatMessageDTO;
  replies: ChatMessageDTO[];
} | null> {
  const db = getDb();
  const parentRows = await db
    .select()
    .from(messages)
    .where(eq(messages.id, parentMessageId))
    .limit(1);

  const parentRow = parentRows[0];
  if (!parentRow) return null;

  const replyRows = await db
    .select()
    .from(messages)
    .where(eq(messages.parentId, parentRow.id))
    .orderBy(asc(messages.id));

  const [hydratedParent, hydratedReplies] = await Promise.all([
    hydrateMessages([parentRow], viewerUserId),
    hydrateMessages(replyRows, viewerUserId),
  ]);

  return {
    parent: hydratedParent[0],
    replies: hydratedReplies,
  };
}

export async function searchWorkspace(
  query: string
): Promise<{ channels: ChannelSummary[]; messages: SearchMessageHit[] }> {
  const db = getDb();
  const q = query.trim();
  const allChannels = await listChannelSummaries();

  if (!q) {
    return {
      channels: allChannels,
      messages: [],
    };
  }

  const pattern = `%${q}%`;
  const matchedChannels = allChannels.filter(
    (c) =>
      c.name.toLowerCase().includes(q.toLowerCase()) ||
      c.slug.toLowerCase().includes(q.toLowerCase()) ||
      c.description.toLowerCase().includes(q.toLowerCase())
  );

  const matchedMsgs = await db
    .select({
      id: messages.id,
      channelId: messages.channelId,
      channelSlug: channels.slug,
      channelName: channels.name,
      parentId: messages.parentId,
      body: messages.body,
      kind: messages.kind,
      createdAt: messages.createdAt,
      authorName: chatUsers.displayName,
      authorHandle: chatUsers.handle,
      authorAvatarColor: chatUsers.avatarColor,
    })
    .from(messages)
    .innerJoin(channels, eq(messages.channelId, channels.id))
    .innerJoin(chatUsers, eq(messages.authorId, chatUsers.id))
    .where(
      or(
        ilike(messages.body, pattern),
        ilike(chatUsers.displayName, pattern),
        ilike(chatUsers.handle, pattern)
      )
    )
    .orderBy(desc(messages.createdAt))
    .limit(24);

  return {
    channels: matchedChannels,
    messages: matchedMsgs.map((m) => ({
      ...m,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

export async function getWorkspaceBootstrap(
  requestedSlug: string,
  currentUserRow: ChatUserRow,
  initialThreadId: number | null
): Promise<WorkspaceBootstrapData | null> {
  const [channelSummaries, roster] = await Promise.all([
    listChannelSummaries(),
    listRosterUsers(),
  ]);

  if (channelSummaries.length === 0) return null;

  const targetSummary =
    channelSummaries.find((c) => c.slug === requestedSlug) ??
    channelSummaries.find((c) => c.slug === "general") ??
    channelSummaries[0];

  const db = getDb();
  const channelRowList = await db
    .select()
    .from(channels)
    .where(eq(channels.id, targetSummary.id))
    .limit(1);

  const channelRow = channelRowList[0];
  if (!channelRow) return null;

  const full = await getChannelMessagesFull(channelRow, currentUserRow.id);

  return {
    currentUser: toPublicUser(currentUserRow),
    demoPersonas: roster.filter((u) => u.isDemo),
    roster,
    channels: channelSummaries,
    activeChannel: targetSummary,
    messages: full.messages,
    latestId: full.latestId,
    syncCursor: full.syncCursor,
    initialThreadId,
  };
}
