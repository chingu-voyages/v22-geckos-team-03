import {
  pgTable,
  serial,
  varchar,
  text,
  boolean,
  integer,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

export type PresenceStatus = "online" | "focus" | "away";
export type MessageKind = "text" | "code" | "poll" | "system";

export interface MessageMetadata {
  language?: string;
  filename?: string;
  question?: string;
  options?: string[];
  isAction?: boolean;
  seedKey?: string;
}

export const chatUsers = pgTable("chat_users", {
  id: serial("id").primaryKey(),
  handle: varchar("handle", { length: 48 }).notNull().unique(),
  displayName: varchar("display_name", { length: 80 }).notNull(),
  roleTitle: varchar("role_title", { length: 80 }).notNull().default("Member"),
  email: varchar("email", { length: 160 }).unique(),
  passwordHash: text("password_hash"),
  avatarColor: varchar("avatar_color", { length: 32 }).notNull().default("#1D4ED8"),
  statusEmoji: varchar("status_emoji", { length: 16 }).notNull().default("💬"),
  statusText: varchar("status_text", { length: 80 }).notNull().default("Available"),
  presence: varchar("presence", { length: 16 })
    .$type<PresenceStatus>()
    .notNull()
    .default("online"),
  isDemo: boolean("is_demo").notNull().default(false),
  isGuest: boolean("is_guest").notNull().default(false),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const channels = pgTable("channels", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 64 }).notNull().unique(),
  name: varchar("name", { length: 80 }).notNull(),
  description: text("description").notNull().default(""),
  icon: varchar("icon", { length: 32 }).notNull().default("hash"),
  createdBy: integer("created_by").references(() => chatUsers.id, {
    onDelete: "set null",
  }),
  isDefault: boolean("is_default").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const messages = pgTable(
  "messages",
  {
    id: serial("id").primaryKey(),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    authorId: integer("author_id")
      .notNull()
      .references(() => chatUsers.id, { onDelete: "cascade" }),
    parentId: integer("parent_id").references((): AnyPgColumn => messages.id, {
      onDelete: "cascade",
    }),
    body: text("body").notNull(),
    kind: varchar("kind", { length: 16 })
      .$type<MessageKind>()
      .notNull()
      .default("text"),
    metadataJson: jsonb("metadata_json").$type<MessageMetadata | null>(),
    isPinned: boolean("is_pinned").notNull().default(false),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("messages_channel_id_id_idx").on(table.channelId, table.id),
    index("messages_parent_id_idx").on(table.parentId),
    index("messages_channel_updated_idx").on(table.channelId, table.updatedAt),
  ]
);

export const messageReactions = pgTable(
  "message_reactions",
  {
    id: serial("id").primaryKey(),
    messageId: integer("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => chatUsers.id, { onDelete: "cascade" }),
    emoji: varchar("emoji", { length: 16 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("message_reactions_msg_user_emoji_idx").on(
      table.messageId,
      table.userId,
      table.emoji
    ),
    index("message_reactions_msg_idx").on(table.messageId),
  ]
);

export const pollVotes = pgTable(
  "poll_votes",
  {
    id: serial("id").primaryKey(),
    messageId: integer("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => chatUsers.id, { onDelete: "cascade" }),
    optionIndex: integer("option_index").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("poll_votes_msg_user_idx").on(table.messageId, table.userId),
    index("poll_votes_msg_idx").on(table.messageId),
  ]
);

export type ChatUserRow = typeof chatUsers.$inferSelect;
export type ChannelRow = typeof channels.$inferSelect;
export type MessageRow = typeof messages.$inferSelect;
export type MessageReactionRow = typeof messageReactions.$inferSelect;
export type PollVoteRow = typeof pollVotes.$inferSelect;
