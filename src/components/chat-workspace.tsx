"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ChevronDown,
  Menu,
  MessageSquare,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";
import { AvatarBadge } from "@/components/avatar-badge";
import { BrandLogo } from "@/components/brand-logo";
import { MessageComposer } from "@/components/message-composer";
import { MessageItem } from "@/components/message-item";
import { RichText } from "@/components/rich-text";
import {
  ChannelIcon,
  CommandPaletteModal,
  CreateChannelModal,
  IdentityAuthModal,
} from "@/components/modals";
import { parseComposerInput } from "@/lib/slash";
import type {
  ChannelSummary,
  ChatMessageDTO,
  PublicUser,
  SearchMessageHit,
  WorkspaceBootstrapData,
} from "@/lib/types";
import { cn, formatRelativeDay } from "@/lib/utils";

type SyncMode = "live" | "idle" | "paused";

const ACTIVE_POLL_MS = 2500;
const IDLE_POLL_MS = 10000;
const IDLE_THRESHOLD_MS = 60_000;
const PAUSE_THRESHOLD_MS = 180_000;
const GROUP_WINDOW_MS = 5 * 60 * 1000;

interface ChatWorkspaceProps {
  initialData: WorkspaceBootstrapData;
}

export function ChatWorkspace({ initialData }: ChatWorkspaceProps) {
  const router = useRouter();

  const [currentUser, setCurrentUser] = useState<PublicUser>(
    initialData.currentUser
  );
  const [roster, setRoster] = useState<PublicUser[]>(initialData.roster);
  const [channels, setChannels] = useState<ChannelSummary[]>(
    initialData.channels
  );
  const [activeChannel, setActiveChannel] = useState<ChannelSummary>(
    initialData.activeChannel
  );
  const [messages, setMessages] = useState<ChatMessageDTO[]>(
    initialData.messages
  );

  // Sync & adaptive polling state
  const [hydrated, setHydrated] = useState(false);
  const [syncMode, setSyncMode] = useState<SyncMode>("live");
  const [unreadChannelIds, setUnreadChannelIds] = useState<Set<number>>(
    () => new Set()
  );

  // Split-pane drawers (Right pane: thread OR pins; Left mobile sidebar)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [rightPane, setRightPane] = useState<"none" | "thread" | "pins">(
    initialData.initialThreadId ? "thread" : "none"
  );
  const [threadParent, setThreadParent] = useState<ChatMessageDTO | null>(null);
  const [threadReplies, setThreadReplies] = useState<ChatMessageDTO[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);

  // Editing & highlighting
  const [editingMessageId, setEditingMessageId] = useState<number | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<number | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  // Modals
  const [createChannelOpen, setCreateChannelOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [identityOpen, setIdentityOpen] = useState(false);

  // Refs for stable adaptive polling & scroll tracking
  const latestIdRef = useRef<number>(initialData.latestId);
  const syncCursorRef = useRef<string>(initialData.syncCursor);
  const lastActivityRef = useRef<number>(Date.now());
  const syncModeRef = useRef<SyncMode>("live");
  const pollingInFlightRef = useRef<boolean>(false);
  const prevChannelCountsRef = useRef<Map<number, number>>(
    new Map(initialData.channels.map((c) => [c.id, c.messageCount]))
  );
  const threadParentIdRef = useRef<number | null>(initialData.initialThreadId);
  const threadLatestIdRef = useRef<number>(0);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const threadScrollRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef<boolean>(true);

  const demoPersonas = useMemo(
    () => roster.filter((u) => u.isDemo),
    [roster]
  );

  const knownChannelSlugs = useMemo(
    () => new Set(channels.map((c) => c.slug)),
    [channels]
  );

  const pinnedMessages = useMemo(
    () => messages.filter((m) => m.isPinned),
    [messages]
  );

  const scrollFeedToBottom = useCallback((smooth = false) => {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? "smooth" : "auto",
    });
    setShowScrollBottom(false);
  }, []);

  useEffect(() => {
    setHydrated(true);
  }, []);

  // Re-sync local state when navigating to a different channel route
  useEffect(() => {
    setActiveChannel(initialData.activeChannel);
    setChannels(initialData.channels);
    setMessages(initialData.messages);
    setCurrentUser(initialData.currentUser);
    setRoster(initialData.roster);
    latestIdRef.current = initialData.latestId;
    syncCursorRef.current = initialData.syncCursor;
    setEditingMessageId(null);
    setMobileSidebarOpen(false);
    setUnreadChannelIds((prev) => {
      if (!prev.has(initialData.activeChannel.id)) return prev;
      const next = new Set(prev);
      next.delete(initialData.activeChannel.id);
      return next;
    });

    requestAnimationFrame(() => scrollFeedToBottom(false));
  }, [initialData, scrollFeedToBottom]);

  // Open thread drawer loader
  const loadThread = useCallback(
    async (parentId: number, syncUrl = true) => {
      threadParentIdRef.current = parentId;
      setRightPane("thread");
      setThreadLoading(true);

      if (syncUrl && typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.set("thread", String(parentId));
        window.history.replaceState({}, "", url.toString());
      }

      try {
        const res = await fetch(`/api/messages/${parentId}/thread`, {
          cache: "no-store",
        });
        if (!res.ok) {
          setRightPane("none");
          threadParentIdRef.current = null;
          return;
        }
        const data = (await res.json()) as {
          parent: ChatMessageDTO;
          replies: ChatMessageDTO[];
        };
        setThreadParent(data.parent);
        setThreadReplies(data.replies);
        threadLatestIdRef.current =
          data.replies.length > 0
            ? data.replies[data.replies.length - 1].id
            : 0;
        requestAnimationFrame(() => {
          const el = threadScrollRef.current;
          if (el) el.scrollTop = 0;
        });
      } finally {
        setThreadLoading(false);
      }
    },
    []
  );

  // Load initial thread if ?thread= query param is present
  useEffect(() => {
    if (initialData.initialThreadId) {
      void loadThread(initialData.initialThreadId, false);
    } else {
      setRightPane("none");
      setThreadParent(null);
      setThreadReplies([]);
      threadParentIdRef.current = null;
    }
  }, [initialData.initialThreadId, initialData.activeChannel.id, loadThread]);

  const closeRightPane = useCallback(() => {
    setRightPane("none");
    setThreadParent(null);
    setThreadReplies([]);
    threadParentIdRef.current = null;
    threadLatestIdRef.current = 0;

    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("thread")) {
        url.searchParams.delete("thread");
        window.history.replaceState({}, "", url.toString());
      }
    }
  }, []);

  // Merge incremental channel delta into state
  const mergeDeltaMessages = useCallback(
    (
      deltaMessages: ChatMessageDTO[],
      existingIds?: number[],
      threadDelta?: ChatMessageDTO[]
    ) => {
      if (deltaMessages.length > 0 || existingIds) {
        setMessages((prev) => {
          const idSet = existingIds ? new Set(existingIds) : null;
          const byId = new Map<number, ChatMessageDTO>();

          for (const msg of prev) {
            if (msg.optimistic) {
              byId.set(msg.id, msg);
              continue;
            }
            if (idSet && !idSet.has(msg.id)) {
              continue; // Deleted remotely
            }
            byId.set(msg.id, msg);
          }

          for (const incoming of deltaMessages) {
            byId.set(incoming.id, incoming);
          }

          const merged = Array.from(byId.values()).sort((a, b) => {
            if (a.optimistic && !b.optimistic) return 1;
            if (!a.optimistic && b.optimistic) return -1;
            return a.id - b.id;
          });

          return merged;
        });

        // Also keep open thread parent synced (e.g. reactions/edits/replyCount)
        if (threadParentIdRef.current !== null) {
          const updatedParent = deltaMessages.find(
            (m) => m.id === threadParentIdRef.current
          );
          if (updatedParent) {
            setThreadParent(updatedParent);
          }
        }
      }

      if (threadDelta && threadDelta.length > 0) {
        setThreadReplies((prev) => {
          const byId = new Map<number, ChatMessageDTO>();
          for (const m of prev) byId.set(m.id, m);
          for (const m of threadDelta) byId.set(m.id, m);
          const merged = Array.from(byId.values()).sort((a, b) => {
            if (a.optimistic && !b.optimistic) return 1;
            if (!a.optimistic && b.optimistic) return -1;
            return a.id - b.id;
          });
          const maxRealId = merged.reduce(
            (acc, m) => (!m.optimistic && m.id > acc ? m.id : acc),
            threadLatestIdRef.current
          );
          threadLatestIdRef.current = maxRealId;
          return merged;
        });

        requestAnimationFrame(() => {
          const el = threadScrollRef.current;
          if (el) el.scrollTop = el.scrollHeight;
        });
      }
    },
    []
  );

  // Full channel refresh (used after switching identity/auth)
  const refreshActiveChannelFull = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/channels/${activeChannel.id}/messages`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      setMessages(data.messages ?? []);
      latestIdRef.current = data.latestId ?? 0;
      syncCursorRef.current = data.syncCursor ?? new Date().toISOString();
      if (data.channels) setChannels(data.channels);
      if (data.roster) setRoster(data.roster);

      if (threadParentIdRef.current) {
        void loadThread(threadParentIdRef.current, false);
      }
    } catch {
      // Transient network error ignored on manual refresh
    }
  }, [activeChannel.id, loadThread]);

  // Incremental cursor poll call (hits (channel_id, id) index)
  const pollIncremental = useCallback(async () => {
    if (pollingInFlightRef.current) return;
    pollingInFlightRef.current = true;
    try {
      const params = new URLSearchParams({
        after: String(latestIdRef.current),
        since: syncCursorRef.current,
      });
      if (threadParentIdRef.current) {
        params.set("threadId", String(threadParentIdRef.current));
        params.set("threadAfter", String(threadLatestIdRef.current));
      }

      const res = await fetch(
        `/api/channels/${activeChannel.id}/messages?${params.toString()}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();

      const prevLatest = latestIdRef.current;
      if (typeof data.latestId === "number") {
        latestIdRef.current = Math.max(latestIdRef.current, data.latestId);
      }
      if (typeof data.syncCursor === "string") {
        syncCursorRef.current = data.syncCursor;
      }

      const incoming: ChatMessageDTO[] = data.messages ?? [];
      const hadNewMessage = incoming.some((m) => m.id > prevLatest);

      mergeDeltaMessages(incoming, data.existingIds, data.threadMessages);

      if (hadNewMessage) {
        if (isNearBottomRef.current) {
          requestAnimationFrame(() => scrollFeedToBottom(true));
        } else {
          setShowScrollBottom(true);
        }
      }

      if (Array.isArray(data.channels)) {
        const nextChannels = data.channels as ChannelSummary[];
        setChannels(nextChannels);

        // Compute unread dot indicators for non-active channels
        const newlyUnread: number[] = [];
        for (const ch of nextChannels) {
          const prevCount = prevChannelCountsRef.current.get(ch.id);
          if (
            prevCount !== undefined &&
            ch.messageCount > prevCount &&
            ch.id !== activeChannel.id
          ) {
            newlyUnread.push(ch.id);
          }
          prevChannelCountsRef.current.set(ch.id, ch.messageCount);
        }
        if (newlyUnread.length > 0) {
          setUnreadChannelIds((prev) => {
            const next = new Set(prev);
            for (const cid of newlyUnread) next.add(cid);
            return next;
          });
        }
      }

      if (Array.isArray(data.roster)) {
        setRoster(data.roster);
      }
    } catch {
      // Silently tolerate transient polling failures
    } finally {
      pollingInFlightRef.current = false;
    }
  }, [activeChannel.id, mergeDeltaMessages, scrollFeedToBottom]);

  // Smart Adaptive Polling Lifecycle:
  // - 2.5s active
  // - 10s after 60s idle
  // - PAUSED completely when document.hidden === true OR idle > 3 min (scales Neon to zero!)
  // - Immediate catch-up on visibilitychange / focus / user activity after pause
  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    function computeMode(): SyncMode {
      if (typeof document !== "undefined" && document.hidden) {
        return "paused";
      }
      const idleMs = Date.now() - lastActivityRef.current;
      if (idleMs >= PAUSE_THRESHOLD_MS) return "paused";
      if (idleMs >= IDLE_THRESHOLD_MS) return "idle";
      return "live";
    }

    function updateMode(next: SyncMode) {
      if (syncModeRef.current !== next) {
        syncModeRef.current = next;
        setSyncMode(next);
      }
    }

    function clearTimer() {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    }

    function scheduleNext() {
      clearTimer();
      if (disposed) return;

      const mode = computeMode();
      updateMode(mode);

      if (mode === "paused") {
        // Complete silence — zero network polls so Neon scales to zero
        return;
      }

      const delay = mode === "live" ? ACTIVE_POLL_MS : IDLE_POLL_MS;
      timerId = setTimeout(async () => {
        if (disposed) return;
        const currentMode = computeMode();
        updateMode(currentMode);
        if (currentMode === "paused") return;

        await pollIncremental();
        scheduleNext();
      }, delay);
    }

    function markActive(triggerCatchUp = false) {
      const wasPaused = syncModeRef.current === "paused";
      lastActivityRef.current = Date.now();
      if (typeof document !== "undefined" && document.hidden) return;

      updateMode("live");
      if (wasPaused || triggerCatchUp) {
        clearTimer();
        void pollIncremental().finally(() => {
          if (!disposed) scheduleNext();
        });
      }
    }

    function onVisibilityChange() {
      if (document.hidden) {
        clearTimer();
        updateMode("paused");
      } else {
        markActive(true);
      }
    }

    function onFocus() {
      if (!document.hidden) {
        markActive(true);
      }
    }

    function onUserInteraction() {
      const wasPaused = syncModeRef.current === "paused";
      const wasIdle = syncModeRef.current === "idle";
      lastActivityRef.current = Date.now();
      if (wasPaused) {
        markActive(true);
      } else if (wasIdle) {
        updateMode("live");
        scheduleNext();
      }
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pointerdown", onUserInteraction, { passive: true });
    window.addEventListener("keydown", onUserInteraction, { passive: true });
    window.addEventListener("mousemove", onUserInteraction, { passive: true });
    window.addEventListener("touchstart", onUserInteraction, { passive: true });

    scheduleNext();

    return () => {
      disposed = true;
      clearTimer();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pointerdown", onUserInteraction);
      window.removeEventListener("keydown", onUserInteraction);
      window.removeEventListener("mousemove", onUserInteraction);
      window.removeEventListener("touchstart", onUserInteraction);
    };
  }, [pollIncremental]);

  // Global Keyboard Shortcuts: ⌘K / Ctrl+K for Search, Escape to close panes/modals
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        if (searchOpen) {
          setSearchOpen(false);
        } else if (createChannelOpen) {
          setCreateChannelOpen(false);
        } else if (identityOpen) {
          setIdentityOpen(false);
        } else if (mobileSidebarOpen) {
          setMobileSidebarOpen(false);
        } else if (rightPane !== "none") {
          closeRightPane();
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    searchOpen,
    createChannelOpen,
    identityOpen,
    mobileSidebarOpen,
    rightPane,
    closeRightPane,
  ]);

  // Optimistic Send (Main channel OR Thread)
  const handleSendMessage = useCallback(
    async (rawBody: string, parentId: number | null = null): Promise<string | null> => {
      const parsed = parseComposerInput(rawBody);
      if (parsed.error) {
        return parsed.error;
      }

      const tempId = -Date.now();
      const nowIso = new Date().toISOString();
      const optimisticMsg: ChatMessageDTO = {
        id: tempId,
        channelId: activeChannel.id,
        channelSlug: activeChannel.slug,
        parentId,
        body: parsed.body,
        kind: parsed.kind,
        metadata: parsed.metadata,
        isPinned: false,
        editedAt: null,
        updatedAt: nowIso,
        createdAt: nowIso,
        author: currentUser,
        reactions: [],
        poll:
          parsed.kind === "poll" && parsed.metadata?.options
            ? {
                question: parsed.metadata.question || parsed.body,
                totalVotes: 0,
                myOptionIndex: null,
                options: parsed.metadata.options.map((label, index) => ({
                  index,
                  label,
                  votes: 0,
                  percentage: 0,
                  votedByMe: false,
                })),
              }
            : null,
        replyCount: 0,
        latestReplyAt: null,
        replyAuthors: [],
        optimistic: true,
      };

      if (parentId === null) {
        setMessages((prev) => [...prev, optimisticMsg]);
        requestAnimationFrame(() => scrollFeedToBottom(true));
      } else {
        setThreadReplies((prev) => [...prev, optimisticMsg]);
        requestAnimationFrame(() => {
          const el = threadScrollRef.current;
          if (el) el.scrollTop = el.scrollHeight;
        });
      }

      try {
        const res = await fetch(`/api/channels/${activeChannel.id}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body: rawBody, parentId }),
        });
        const data = await res.json();

        if (!res.ok) {
          if (parentId === null) {
            setMessages((prev) => prev.filter((m) => m.id !== tempId));
          } else {
            setThreadReplies((prev) => prev.filter((m) => m.id !== tempId));
          }
          return data.error || "Failed to send message";
        }

        const saved = data.message as ChatMessageDTO;

        if (parentId === null) {
          latestIdRef.current = Math.max(latestIdRef.current, saved.id);
          syncCursorRef.current = saved.updatedAt;
          setMessages((prev) => {
            const withoutTemp = prev.filter(
              (m) => m.id !== tempId && m.id !== saved.id
            );
            return [...withoutTemp, saved].sort((a, b) => a.id - b.id);
          });
          requestAnimationFrame(() => scrollFeedToBottom(true));
        } else {
          threadLatestIdRef.current = Math.max(
            threadLatestIdRef.current,
            saved.id
          );
          setThreadReplies((prev) => {
            const withoutTemp = prev.filter(
              (m) => m.id !== tempId && m.id !== saved.id
            );
            return [...withoutTemp, saved].sort((a, b) => a.id - b.id);
          });

          // Optimistically bump parent reply counter in main stream & drawer
          const bumpParent = (m: ChatMessageDTO): ChatMessageDTO => {
            if (m.id !== parentId) return m;
            const hasAuthor = m.replyAuthors.some(
              (a) => a.id === currentUser.id
            );
            return {
              ...m,
              replyCount: m.replyCount + 1,
              latestReplyAt: saved.createdAt,
              replyAuthors: hasAuthor
                ? m.replyAuthors
                : [
                    ...m.replyAuthors,
                    {
                      id: currentUser.id,
                      displayName: currentUser.displayName,
                      avatarColor: currentUser.avatarColor,
                    },
                  ].slice(0, 4),
            };
          };

          setMessages((prev) => prev.map(bumpParent));
          setThreadParent((prev) => (prev ? bumpParent(prev) : null));
        }

        return null;
      } catch {
        if (parentId === null) {
          setMessages((prev) => prev.filter((m) => m.id !== tempId));
        } else {
          setThreadReplies((prev) => prev.filter((m) => m.id !== tempId));
        }
        return "Network error sending message";
      }
    },
    [activeChannel.id, activeChannel.slug, currentUser, scrollFeedToBottom]
  );

  // Toggle Emoji Reaction (optimistic + Postgres)
  const handleToggleReaction = useCallback(
    async (messageId: number, emoji: string) => {
      const applyOptimistic = (m: ChatMessageDTO): ChatMessageDTO => {
        if (m.id !== messageId) return m;
        const existing = m.reactions.find((r) => r.emoji === emoji);
        let nextReactions = [...m.reactions];
        if (existing) {
          if (existing.reactedByMe) {
            const nextCount = existing.count - 1;
            if (nextCount <= 0) {
              nextReactions = nextReactions.filter((r) => r.emoji !== emoji);
            } else {
              nextReactions = nextReactions.map((r) =>
                r.emoji === emoji
                  ? {
                      ...r,
                      count: nextCount,
                      reactedByMe: false,
                      userNames: r.userNames.filter(
                        (n) => n !== currentUser.displayName
                      ),
                    }
                  : r
              );
            }
          } else {
            nextReactions = nextReactions.map((r) =>
              r.emoji === emoji
                ? {
                    ...r,
                    count: r.count + 1,
                    reactedByMe: true,
                    userNames: [...r.userNames, currentUser.displayName],
                  }
                : r
            );
          }
        } else {
          nextReactions.push({
            emoji,
            count: 1,
            reactedByMe: true,
            userNames: [currentUser.displayName],
          });
        }
        return { ...m, reactions: nextReactions };
      };

      setMessages((prev) => prev.map(applyOptimistic));
      setThreadReplies((prev) => prev.map(applyOptimistic));
      setThreadParent((prev) => (prev ? applyOptimistic(prev) : null));

      try {
        const res = await fetch(`/api/messages/${messageId}/reactions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ emoji }),
        });
        if (!res.ok) return;
        const data = await res.json();
        const updated = data.message as ChatMessageDTO;
        setMessages((prev) =>
          prev.map((m) => (m.id === updated.id ? updated : m))
        );
        setThreadReplies((prev) =>
          prev.map((m) => (m.id === updated.id ? updated : m))
        );
        setThreadParent((prev) =>
          prev && prev.id === updated.id ? updated : prev
        );
      } catch {
        // Next poll will reconcile
      }
    },
    [currentUser.displayName]
  );

  // Vote on Interactive Poll Card
  const handleVotePoll = useCallback(
    async (messageId: number, optionIndex: number) => {
      try {
        const res = await fetch(`/api/messages/${messageId}/poll`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ optionIndex }),
        });
        if (!res.ok) return;
        const data = await res.json();
        const updated = data.message as ChatMessageDTO;
        setMessages((prev) =>
          prev.map((m) => (m.id === updated.id ? updated : m))
        );
        setThreadReplies((prev) =>
          prev.map((m) => (m.id === updated.id ? updated : m))
        );
      } catch {
        // Ignore transient network error
      }
    },
    []
  );

  // Pin / Unpin message
  const handleTogglePin = useCallback(async (message: ChatMessageDTO) => {
    const nextPinned = !message.isPinned;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === message.id ? { ...m, isPinned: nextPinned } : m
      )
    );
    try {
      const res = await fetch(`/api/messages/${message.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPinned: nextPinned }),
      });
      if (!res.ok) return;
      const data = await res.json();
      const updated = data.message as ChatMessageDTO;
      setMessages((prev) =>
        prev.map((m) => (m.id === updated.id ? updated : m))
      );
    } catch {
      // Next poll reconciles
    }
  }, []);

  // Edit own message
  const handleSaveEdit = useCallback(
    async (messageId: number, newBody: string) => {
      const res = await fetch(`/api/messages/${messageId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: newBody }),
      });
      if (!res.ok) return;
      const data = await res.json();
      const updated = data.message as ChatMessageDTO;
      setMessages((prev) =>
        prev.map((m) => (m.id === updated.id ? updated : m))
      );
      setThreadReplies((prev) =>
        prev.map((m) => (m.id === updated.id ? updated : m))
      );
      setThreadParent((prev) =>
        prev && prev.id === updated.id ? updated : prev
      );
      setEditingMessageId(null);
    },
    []
  );

  // Delete own message
  const handleDeleteMessage = useCallback(
    async (messageId: number) => {
      const res = await fetch(`/api/messages/${messageId}`, {
        method: "DELETE",
      });
      if (!res.ok) return;
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      setThreadReplies((prev) => prev.filter((m) => m.id !== messageId));
      if (threadParentIdRef.current === messageId) {
        closeRightPane();
      } else if (threadParentIdRef.current !== null) {
        // Refresh parent reply counter if we deleted a reply
        void loadThread(threadParentIdRef.current, false);
      }
    },
    [closeRightPane, loadThread]
  );

  // Up-arrow quick-edit last own text message
  const handleEditLastMessage = useCallback(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (
        !m.optimistic &&
        m.author.id === currentUser.id &&
        (m.kind === "text" || m.kind === "code")
      ) {
        setEditingMessageId(m.id);
        return;
      }
    }
  }, [messages, currentUser.id]);

  // Navigation helpers
  const navigateToChannel = useCallback(
    (slug: string, threadId?: number | null) => {
      setMobileSidebarOpen(false);
      const targetUrl = threadId
        ? `/c/${slug}?thread=${threadId}`
        : `/c/${slug}`;
      if (slug === activeChannel.slug) {
        if (threadId) {
          void loadThread(threadId, true);
        }
        return;
      }
      router.push(targetUrl);
    },
    [activeChannel.slug, loadThread, router]
  );

  const handleJumpToSearchHit = useCallback(
    (hit: SearchMessageHit) => {
      if (hit.channelSlug !== activeChannel.slug) {
        navigateToChannel(hit.channelSlug, hit.parentId ?? null);
        return;
      }
      if (hit.parentId) {
        void loadThread(hit.parentId, true);
        return;
      }
      setHighlightedMsgId(hit.id);
      const el = document.getElementById(`msg-${hit.id}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => setHighlightedMsgId(null), 2600);
    },
    [activeChannel.slug, loadThread, navigateToChannel]
  );

  // Group consecutive messages & insert day dividers
  const streamEntries = useMemo(() => {
    const entries: Array<
      | { type: "day"; key: string; label: string }
      | { type: "message"; message: ChatMessageDTO; grouped: boolean }
    > = [];

    let lastDay = "";
    let prevMsg: ChatMessageDTO | null = null;

    for (const msg of messages) {
      const dayLabel = formatRelativeDay(msg.createdAt, !hydrated);
      if (dayLabel !== lastDay) {
        entries.push({
          type: "day",
          key: `day-${dayLabel}-${msg.id}`,
          label: dayLabel,
        });
        lastDay = dayLabel;
        prevMsg = null;
      }

      const canGroup =
        prevMsg !== null &&
        msg.kind === "text" &&
        prevMsg.kind !== "system" &&
        !msg.isPinned &&
        !msg.metadata?.isAction &&
        prevMsg.author.id === msg.author.id &&
        new Date(msg.createdAt).getTime() -
          new Date(prevMsg.createdAt).getTime() <=
          GROUP_WINDOW_MS;

      entries.push({ type: "message", message: msg, grouped: canGroup });
      prevMsg = msg;
    }

    return entries;
  }, [messages, hydrated]);

  const onlineCount = useMemo(
    () => roster.filter((u) => u.presence !== "away").length,
    [roster]
  );

  /* ============================================================================
   * Sidebar Content (shared between Desktop rail and Mobile slide-over drawer)
   * ========================================================================== */
  const sidebarInner = (
    <div className="flex h-full flex-col bg-[#F2F4F7]">
      {/* Brand Header & Live Sync Pill */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E5E7EB] px-3.5">
        <Link
          href="/c/general"
          className="flex min-w-0 items-center gap-2.5 focus:outline-none"
        >
          <BrandLogo className="h-7 w-7" />
          <div className="min-w-0">
            <div className="truncate font-display text-[15px] font-bold leading-tight tracking-[-0.02em] text-[#111827]">
              Serverless Chat
            </div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  syncMode === "live"
                    ? "animate-live-dot bg-[#10B981]"
                    : syncMode === "idle"
                      ? "bg-[#D97706]"
                      : "bg-[#9CA3AF]"
                )}
              />
              <span className="font-mono-tabular text-[10.5px] text-[#6B7280]">
                {syncMode === "live"
                  ? "Connected · Live"
                  : syncMode === "idle"
                    ? "Idle · 10s sync"
                    : "Paused (idle)"}
              </span>
            </div>
          </div>
        </Link>

        {syncMode === "paused" ? (
          <button
            type="button"
            onClick={() => {
              lastActivityRef.current = Date.now();
              syncModeRef.current = "live";
              setSyncMode("live");
              void pollIncremental();
            }}
            title="Resume live sync"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-[#E5E7EB] bg-white text-[#1D4ED8] hover:bg-[#EFF6FF]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#6B7280] hover:bg-[#E5E7EB] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* ⌘K Search Trigger */}
      <div className="px-3 pt-3 pb-2">
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label="Search workspace"
          className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[13px] text-[#6B7280] shadow-[0_1px_2px_rgba(17,24,39,0.03)] transition hover:border-[#D1D5DB] hover:text-[#111827]"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5 text-[#9CA3AF]" />
            <span>Search...</span>
          </span>
          <kbd className="font-mono-tabular rounded border border-[#E5E7EB] bg-[#F8FAFC] px-1.5 py-0.5 text-[10.5px] font-medium text-[#6B7280]">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Channels & Roster Scroll Region */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2">
        {/* Channels Section */}
        <div className="mb-5">
          <div className="mb-1 flex items-center justify-between px-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
              Channels
            </span>
            <button
              type="button"
              onClick={() => setCreateChannelOpen(true)}
              title="New Channel"
              aria-label="New Channel"
              className="flex h-5 w-5 items-center justify-center rounded text-[#6B7280] transition hover:bg-[#E5E7EB] hover:text-[#111827]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <nav aria-label="Channels" className="space-y-0.5">
            {channels.map((ch) => {
              const isActive = ch.id === activeChannel.id;
              const isUnread = unreadChannelIds.has(ch.id) && !isActive;
              return (
                <Link
                  key={ch.id}
                  href={`/c/${ch.slug}`}
                  onClick={() => setMobileSidebarOpen(false)}
                  className={cn(
                    "group flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[13.5px] transition",
                    isActive
                      ? "bg-[#EFF6FF] font-semibold text-[#1D4ED8] shadow-[inset_0_0_0_1px_#DBEAFE]"
                      : "font-medium text-[#374151] hover:bg-[#E5E7EB]/60 hover:text-[#111827]"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <ChannelIcon
                      icon={ch.icon}
                      className={cn(
                        "h-3.5 w-3.5",
                        isActive
                          ? "text-[#1D4ED8]"
                          : "text-[#6B7280] group-hover:text-[#374151]"
                      )}
                    />
                    <span className="truncate">{ch.name}</span>
                  </span>
                  {isUnread ? (
                    <span
                      className="h-2 w-2 shrink-0 rounded-full bg-[#D97706]"
                      title="Unread messages"
                    />
                  ) : (
                    <span
                      className={cn(
                        "font-mono-tabular text-[11px]",
                        isActive ? "text-[#1D4ED8]/75" : "text-[#9CA3AF]"
                      )}
                    >
                      {ch.messageCount}
                    </span>
                  )}
                </Link>
              );
            })}

            <button
              type="button"
              onClick={() => setCreateChannelOpen(true)}
              className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-[#6B7280] transition hover:bg-[#E5E7EB]/60 hover:text-[#1D4ED8]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Channel</span>
            </button>
          </nav>
        </div>

        {/* Online Roster */}
        <div>
          <div className="mb-1.5 flex items-center justify-between px-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
              Workspace · {onlineCount} active
            </span>
          </div>
          <div className="space-y-0.5">
            {roster.slice(0, 10).map((member) => {
              const isMe = member.id === currentUser.id;
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => setIdentityOpen(true)}
                  title={`${member.displayName} — ${member.statusEmoji} ${member.statusText}`}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-[#E5E7EB]/60"
                >
                  <AvatarBadge
                    name={member.displayName}
                    color={member.avatarColor}
                    size="sm"
                    presence={member.presence}
                    showPresence
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-[13px] font-medium text-[#1F2937]">
                        {member.displayName}
                      </span>
                      {isMe && (
                        <span className="font-mono-tabular text-[10px] text-[#1D4ED8]">
                          (you)
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[11px] text-[#6B7280]">
                      {member.statusEmoji} {member.statusText}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Identity Switcher Card */}
      <div className="shrink-0 border-t border-[#E5E7EB] p-2.5">
        <button
          type="button"
          onClick={() => setIdentityOpen(true)}
          data-testid="identity-switcher-btn"
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white p-2 text-left shadow-[0_1px_2px_rgba(17,24,39,0.04)] transition hover:border-[#CBD5E1] hover:shadow-xs"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <AvatarBadge
              name={currentUser.displayName}
              color={currentUser.avatarColor}
              size="sm"
              presence={currentUser.presence}
              showPresence
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-[13px] font-semibold text-[#111827]">
                  {currentUser.displayName}
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded px-1 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider",
                    currentUser.isGuest
                      ? "bg-[#F3F4F6] text-[#6B7280]"
                      : "bg-[#EFF6FF] text-[#1D4ED8]"
                  )}
                >
                  {currentUser.isGuest ? "Guest" : "Member"}
                </span>
              </div>
              <div className="truncate text-[11px] text-[#6B7280]">
                Switch persona · Sign in
              </div>
            </div>
          </div>
          <ChevronDown className="h-4 w-4 shrink-0 text-[#9CA3AF]" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#FFFFFF] text-[#111827]">
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-[256px] shrink-0 border-r border-[#E5E7EB] lg:block">
        {sidebarInner}
      </aside>

      {/* Mobile Left Slide-Over Sidebar */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Channel navigation"
        >
          <div
            className="fixed inset-0 bg-[#111827]/35 backdrop-blur-[1px]"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="relative z-10 h-full w-[276px] max-w-[85vw] border-r border-[#E5E7EB] shadow-2xl">
            {sidebarInner}
          </aside>
        </div>
      )}

      {/* Main Message Stage */}
      <main className="flex min-w-0 flex-1 flex-col bg-[#FFFFFF]">
        {/* Sticky 56px Channel Header */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white px-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open channels menu"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] text-[#374151] hover:bg-[#F3F4F6] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1D4ED8]">
                <ChannelIcon icon={activeChannel.icon} className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate font-display text-[16px] font-bold tracking-[-0.02em] text-[#111827]">
                    #{activeChannel.name}
                  </h1>
                  <span className="hidden h-3.5 w-px bg-[#E5E7EB] sm:inline-block" />
                  {activeChannel.description && (
                    <p className="hidden truncate text-[12.5px] text-[#6B7280] sm:block">
                      {activeChannel.description}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Header Controls */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setRightPane((prev) => (prev === "pins" ? "none" : "pins"))
              }
              title="Pinned messages"
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition",
                rightPane === "pins"
                  ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                  : "border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F8FAFC] hover:text-[#111827]"
              )}
            >
              <Pin className="h-3.5 w-3.5 text-[#D97706]" />
              <span className="hidden sm:inline">Pinned</span>
              <span className="font-mono-tabular text-[11px]">
                {pinnedMessages.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Open global search"
              title="Search workspace (⌘K)"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[12px] font-medium text-[#4B5563] transition hover:bg-[#F8FAFC] hover:text-[#111827]"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Search</span>
            </button>

            <button
              type="button"
              onClick={() => setIdentityOpen(true)}
              title="Workspace members & identity"
              className="hidden h-8 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 text-[12px] font-medium text-[#374151] transition hover:border-[#D1D5DB] sm:inline-flex"
            >
              <Users className="h-3.5 w-3.5 text-[#10B981]" />
              <span className="font-mono-tabular">{roster.length}</span>
            </button>
          </div>
        </header>

        {/* Scrollable Message Stream */}
        <div className="relative flex-1 overflow-hidden">
          <div
            ref={feedRef}
            onScroll={() => {
              const el = feedRef.current;
              if (!el) return;
              const distFromBottom =
                el.scrollHeight - el.scrollTop - el.clientHeight;
              isNearBottomRef.current = distFromBottom < 120;
              if (isNearBottomRef.current) {
                setShowScrollBottom(false);
              }
            }}
            className="h-full overflow-y-auto pb-4"
          >
            {/* Channel Intro Header */}
            <div className="border-b border-[#F3F4F6] px-4 pt-6 pb-5 sm:px-6">
              <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] text-[#1D4ED8]">
                <ChannelIcon icon={activeChannel.icon} className="h-5 w-5" />
              </div>
              <h2 className="font-display text-[22px] font-bold tracking-[-0.025em] text-[#111827]">
                Welcome to #{activeChannel.name}
              </h2>
              <p className="mt-1 max-w-2xl text-[14px] leading-relaxed text-[#4B5563]">
                {activeChannel.description ||
                  `This is the start of the #${activeChannel.name} channel. Messages sync live across tabs and persist in Neon Postgres.`}
              </p>
            </div>

            {/* Messages */}
            <div className="pt-2">
              {streamEntries.map((entry) => {
                if (entry.type === "day") {
                  return (
                    <div
                      key={entry.key}
                      className="my-3 flex items-center gap-3 px-4 sm:px-6"
                    >
                      <span className="h-px flex-1 bg-[#E5E7EB]" />
                      <span className="font-mono-tabular rounded-full border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-medium text-[#6B7280]">
                        {entry.label}
                      </span>
                      <span className="h-px flex-1 bg-[#E5E7EB]" />
                    </div>
                  );
                }

                return (
                  <MessageItem
                    key={entry.message.id}
                    message={entry.message}
                    currentUserId={currentUser.id}
                    grouped={entry.grouped}
                    isHydrated={hydrated}
                    isHighlighted={highlightedMsgId === entry.message.id}
                    isEditing={editingMessageId === entry.message.id}
                    knownChannelSlugs={knownChannelSlugs}
                    onSelectChannelSlug={(slug) => navigateToChannel(slug)}
                    onToggleReaction={handleToggleReaction}
                    onOpenThread={(m) => void loadThread(m.id, true)}
                    onTogglePin={handleTogglePin}
                    onStartEdit={(id) => setEditingMessageId(id)}
                    onCancelEdit={() => setEditingMessageId(null)}
                    onSaveEdit={handleSaveEdit}
                    onDelete={handleDeleteMessage}
                    onVotePoll={handleVotePoll}
                  />
                );
              })}
            </div>
          </div>

          {showScrollBottom && (
            <button
              type="button"
              onClick={() => scrollFeedToBottom(true)}
              className="absolute right-6 bottom-4 z-20 inline-flex items-center gap-1.5 rounded-full bg-[#1D4ED8] px-3.5 py-1.5 text-[12px] font-medium text-white shadow-lg transition hover:bg-[#1E40AF]"
            >
              <ArrowDown className="h-3.5 w-3.5" />
              <span>New messages</span>
            </button>
          )}
        </div>

        {/* Anchored Smart Composer */}
        <MessageComposer
          placeholder={`Message #${activeChannel.name}...`}
          ariaLabel={`Message #${activeChannel.name}`}
          onSend={(body) => handleSendMessage(body, null)}
          onEditLastMessage={handleEditLastMessage}
        />
      </main>

      {/* Right Split-Pane Drawer: Thread OR Pinned Messages */}
      {rightPane !== "none" && (
        <>
          {/* Mobile backdrop for right drawer */}
          <div
            className="fixed inset-0 z-30 bg-[#111827]/25 backdrop-blur-[1px] xl:hidden"
            onClick={closeRightPane}
          />
          <aside
            aria-label={
              rightPane === "thread" ? "Message thread" : "Pinned messages"
            }
            className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[390px] flex-col border-l border-[#E5E7EB] bg-[#F8FAFC] shadow-2xl xl:static xl:z-auto xl:w-[376px] xl:max-w-none xl:shrink-0 xl:shadow-none"
          >
            {/* Right Pane Header */}
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E5E7EB] bg-white px-4">
              <div className="flex items-center gap-2">
                {rightPane === "thread" ? (
                  <>
                    <MessageSquare className="h-4 w-4 text-[#1D4ED8]" />
                    <h2 className="font-display text-[15px] font-bold tracking-[-0.02em] text-[#111827]">
                      Thread
                    </h2>
                    <span className="font-mono-tabular text-[12px] text-[#6B7280]">
                      #{activeChannel.name}
                    </span>
                  </>
                ) : (
                  <>
                    <Pin className="h-4 w-4 text-[#D97706]" />
                    <h2 className="font-display text-[15px] font-bold tracking-[-0.02em] text-[#111827]">
                      Pinned Messages
                    </h2>
                    <span className="font-mono-tabular rounded-full bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
                      {pinnedMessages.length}
                    </span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={closeRightPane}
                aria-label="Close side drawer"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {rightPane === "thread" ? (
              <>
                <div
                  ref={threadScrollRef}
                  className="flex-1 overflow-y-auto py-3"
                >
                  {threadLoading && !threadParent ? (
                    <div className="px-4 py-8 text-center text-[13px] text-[#6B7280]">
                      Loading thread...
                    </div>
                  ) : threadParent ? (
                    <>
                      <MessageItem
                        message={threadParent}
                        currentUserId={currentUser.id}
                        inThread
                        isHydrated={hydrated}
                        isEditing={editingMessageId === threadParent.id}
                        knownChannelSlugs={knownChannelSlugs}
                        onSelectChannelSlug={(slug) => navigateToChannel(slug)}
                        onToggleReaction={handleToggleReaction}
                        onStartEdit={(id) => setEditingMessageId(id)}
                        onCancelEdit={() => setEditingMessageId(null)}
                        onSaveEdit={handleSaveEdit}
                        onDelete={handleDeleteMessage}
                        onVotePoll={handleVotePoll}
                      />

                      <div className="my-3 flex items-center gap-3 px-4">
                        <span className="font-mono-tabular text-[11.5px] font-medium text-[#6B7280]">
                          {threadReplies.length}{" "}
                          {threadReplies.length === 1 ? "reply" : "replies"}
                        </span>
                        <span className="h-px flex-1 bg-[#E5E7EB]" />
                      </div>

                      {threadReplies.length === 0 ? (
                        <p className="px-4 py-4 text-[13px] text-[#6B7280]">
                          No replies yet. Start the discussion below.
                        </p>
                      ) : (
                        <div className="space-y-0.5">
                          {threadReplies.map((reply) => (
                            <MessageItem
                              key={reply.id}
                              message={reply}
                              currentUserId={currentUser.id}
                              inThread
                              isHydrated={hydrated}
                              isEditing={editingMessageId === reply.id}
                              knownChannelSlugs={knownChannelSlugs}
                              onSelectChannelSlug={(slug) =>
                                navigateToChannel(slug)
                              }
                              onToggleReaction={handleToggleReaction}
                              onStartEdit={(id) => setEditingMessageId(id)}
                              onCancelEdit={() => setEditingMessageId(null)}
                              onSaveEdit={handleSaveEdit}
                              onDelete={handleDeleteMessage}
                              onVotePoll={handleVotePoll}
                            />
                          ))}
                        </div>
                      )}
                    </>
                  ) : null}
                </div>

                {threadParent && (
                  <MessageComposer
                    compact
                    placeholder="Reply in thread..."
                    ariaLabel="Reply in thread"
                    onSend={(body) => handleSendMessage(body, threadParent.id)}
                  />
                )}
              </>
            ) : (
              <div className="flex-1 overflow-y-auto p-3">
                {pinnedMessages.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-white p-6 text-center">
                    <Pin className="mx-auto mb-2 h-5 w-5 text-[#9CA3AF]" />
                    <p className="text-[13.5px] font-medium text-[#374151]">
                      No pinned messages yet
                    </p>
                    <p className="mt-1 text-[12px] text-[#6B7280]">
                      Hover any message and click the pin icon to keep key
                      decisions handy.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {pinnedMessages.map((pm) => (
                      <div
                        key={pm.id}
                        className="rounded-xl border border-[#E5E7EB] bg-white p-3 shadow-[0_1px_2px_rgba(17,24,39,0.03)]"
                      >
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <AvatarBadge
                              name={pm.author.displayName}
                              color={pm.author.avatarColor}
                              size="xs"
                            />
                            <span className="text-[12.5px] font-semibold text-[#111827]">
                              {pm.author.displayName}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleTogglePin(pm)}
                            className="text-[11px] font-medium text-[#6B7280] hover:text-[#DC2626]"
                          >
                            Unpin
                          </button>
                        </div>
                        <div className="line-clamp-4">
                          <RichText
                            text={pm.body}
                            knownChannelSlugs={knownChannelSlugs}
                            onSelectChannelSlug={(slug) =>
                              navigateToChannel(slug)
                            }
                            className="text-[13px] leading-relaxed text-[#374151]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setHighlightedMsgId(pm.id);
                            const el = document.getElementById(`msg-${pm.id}`);
                            el?.scrollIntoView({
                              behavior: "smooth",
                              block: "center",
                            });
                            setTimeout(() => setHighlightedMsgId(null), 2200);
                          }}
                          className="mt-2 text-[11.5px] font-medium text-[#1D4ED8] hover:underline"
                        >
                          Jump to message
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </aside>
        </>
      )}

      {/* Modals */}
      <CreateChannelModal
        open={createChannelOpen}
        onClose={() => setCreateChannelOpen(false)}
        onCreated={(created, allChannels) => {
          setChannels(allChannels);
          router.push(`/c/${created.slug}`);
        }}
      />

      <CommandPaletteModal
        open={searchOpen}
        channels={channels}
        onClose={() => setSearchOpen(false)}
        onSelectChannel={(slug) => navigateToChannel(slug)}
        onJumpToMessage={handleJumpToSearchHit}
        onOpenCreateChannel={() => setCreateChannelOpen(true)}
        onOpenIdentity={() => setIdentityOpen(true)}
      />

      <IdentityAuthModal
        open={identityOpen}
        currentUser={currentUser}
        demoPersonas={demoPersonas}
        onClose={() => setIdentityOpen(false)}
        onAuthChanged={(user, nextRoster) => {
          setCurrentUser(user);
          setRoster(nextRoster);
          void refreshActiveChannelFull();
        }}
      />
    </div>
  );
}
