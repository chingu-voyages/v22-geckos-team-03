import type { MessageKind, MessageMetadata, PresenceStatus } from "@/db/schema";

export interface PublicUser {
  id: number;
  handle: string;
  displayName: string;
  roleTitle: string;
  avatarColor: string;
  statusEmoji: string;
  statusText: string;
  presence: PresenceStatus;
  isDemo: boolean;
  isGuest: boolean;
  lastSeenAt: string;
}

export interface ChannelSummary {
  id: number;
  slug: string;
  name: string;
  description: string;
  icon: string;
  isDefault: boolean;
  messageCount: number;
  latestMessageAt: string | null;
  createdAt: string;
}

export interface ReactionSummary {
  emoji: string;
  count: number;
  reactedByMe: boolean;
  userNames: string[];
}

export interface PollOptionSummary {
  index: number;
  label: string;
  votes: number;
  percentage: number;
  votedByMe: boolean;
}

export interface PollSummary {
  question: string;
  options: PollOptionSummary[];
  totalVotes: number;
  myOptionIndex: number | null;
}

export interface ReplyAuthorBadge {
  id: number;
  displayName: string;
  avatarColor: string;
}

export interface ChatMessageDTO {
  id: number;
  channelId: number;
  channelSlug?: string;
  parentId: number | null;
  body: string;
  kind: MessageKind;
  metadata: MessageMetadata | null;
  isPinned: boolean;
  editedAt: string | null;
  updatedAt: string;
  createdAt: string;
  author: PublicUser;
  reactions: ReactionSummary[];
  poll: PollSummary | null;
  replyCount: number;
  latestReplyAt: string | null;
  replyAuthors: ReplyAuthorBadge[];
  optimistic?: boolean;
}

export interface SearchMessageHit {
  id: number;
  channelId: number;
  channelSlug: string;
  channelName: string;
  parentId: number | null;
  body: string;
  kind: MessageKind;
  createdAt: string;
  authorName: string;
  authorHandle: string;
  authorAvatarColor: string;
}

export interface WorkspaceBootstrapData {
  currentUser: PublicUser;
  demoPersonas: PublicUser[];
  roster: PublicUser[];
  channels: ChannelSummary[];
  activeChannel: ChannelSummary;
  messages: ChatMessageDTO[];
  latestId: number;
  syncCursor: string;
  initialThreadId: number | null;
}
