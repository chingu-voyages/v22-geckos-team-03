"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Coffee,
  Hash,
  LogIn,
  LogOut,
  Megaphone,
  MessageSquare,
  Palette,
  Plus,
  Rocket,
  Search,
  Sparkles,
  Terminal,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type { PresenceStatus } from "@/db/schema";
import { AvatarBadge } from "@/components/avatar-badge";
import type {
  ChannelSummary,
  PublicUser,
  SearchMessageHit,
} from "@/lib/types";
import {
  AVATAR_PALETTE,
  cn,
  formatRelativeShort,
  slugifyChannel,
  stripMarkdown,
} from "@/lib/utils";

export function ChannelIcon({
  icon,
  className,
}: {
  icon: string;
  className?: string;
}) {
  const cls = cn("h-4 w-4 shrink-0", className);
  switch (icon) {
    case "rocket":
      return <Rocket className={cls} />;
    case "palette":
      return <Palette className={cls} />;
    case "coffee":
      return <Coffee className={cls} />;
    case "terminal":
      return <Terminal className={cls} />;
    case "megaphone":
      return <Megaphone className={cls} />;
    case "sparkles":
      return <Sparkles className={cls} />;
    default:
      return <Hash className={cls} />;
  }
}

/* ============================================================================
 * 1. Create Channel Modal
 * ========================================================================== */
const CHANNEL_ICONS = [
  { id: "hash", label: "General" },
  { id: "rocket", label: "Launch" },
  { id: "terminal", label: "Engineering" },
  { id: "palette", label: "Design" },
  { id: "megaphone", label: "Updates" },
  { id: "coffee", label: "Social" },
  { id: "sparkles", label: "Ideas" },
] as const;

export function CreateChannelModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (channel: ChannelSummary, allChannels: ChannelSummary[]) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState<string>("hash");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setName("");
      setDescription("");
      setIcon("hash");
      setError(null);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  if (!open) return null;

  const previewSlug = slugifyChannel(name);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!previewSlug || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: previewSlug,
          description: description.trim(),
          icon,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create channel");
        return;
      }
      onCreated(data.channel, data.channels);
      onClose();
    } catch {
      setError("Network error creating channel");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/35 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-channel-title"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_24px_60px_rgba(17,24,39,0.18)]"
      >
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
          <div>
            <h2
              id="create-channel-title"
              className="font-display text-[17px] font-bold tracking-[-0.02em] text-[#111827]"
            >
              Create a channel
            </h2>
            <p className="text-[12.5px] text-[#6B7280]">
              Organize focused discussions with persistent history & threads.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12.5px] text-[#B91C1C]">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="channel-name-input"
              className="mb-1.5 block text-[12.5px] font-medium text-[#374151]"
            >
              Channel name
            </label>
            <div className="flex items-center rounded-lg border border-[#D1D5DB] bg-[#F8FAFC] px-3 focus-within:border-[#1D4ED8] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1D4ED8]/15">
              <span className="font-mono-tabular text-[14px] text-[#9CA3AF]">
                #
              </span>
              <input
                ref={inputRef}
                id="channel-name-input"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="launch-war-room"
                className="w-full bg-transparent px-1.5 py-2 text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none"
              />
            </div>
            {previewSlug && (
              <p className="font-mono-tabular mt-1 text-[11px] text-[#6B7280]">
                URL: /c/{previewSlug}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="channel-topic-input"
              className="mb-1.5 block text-[12.5px] font-medium text-[#374151]"
            >
              Topic / Description{" "}
              <span className="font-normal text-[#9CA3AF]">(optional)</span>
            </label>
            <input
              id="channel-topic-input"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Release coordination, rollouts, and live telemetry"
              className="w-full rounded-lg border border-[#D1D5DB] bg-[#F8FAFC] px-3 py-2 text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1D4ED8] focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-[12.5px] font-medium text-[#374151]">
              Channel icon
            </span>
            <div className="flex flex-wrap gap-1.5">
              {CHANNEL_ICONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setIcon(opt.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition",
                    icon === opt.id
                      ? "border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]"
                      : "border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB]"
                  )}
                >
                  <ChannelIcon icon={opt.id} className="h-3.5 w-3.5" />
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-[13px] font-medium text-[#4B5563] hover:bg-[#F9FAFB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!previewSlug || submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-[13px] font-medium text-white transition hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{submitting ? "Creating..." : "Create Channel"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. Global Command & Search Palette (⌘K)
 * ========================================================================== */
export function CommandPaletteModal({
  open,
  channels,
  onClose,
  onSelectChannel,
  onJumpToMessage,
  onOpenCreateChannel,
  onOpenIdentity,
}: {
  open: boolean;
  channels: ChannelSummary[];
  onClose: () => void;
  onSelectChannel: (slug: string) => void;
  onJumpToMessage: (hit: SearchMessageHit) => void;
  onOpenCreateChannel: () => void;
  onOpenIdentity: () => void;
}) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [matchedChannels, setMatchedChannels] =
    useState<ChannelSummary[]>(channels);
  const [matchedMessages, setMatchedMessages] = useState<SearchMessageHit[]>(
    []
  );
  const inputRef = useRef<HTMLInputElement | null>(null);

  const channelsRef = useRef(channels);
  channelsRef.current = channels;

  useEffect(() => {
    if (open) {
      setQuery("");
      setMatchedChannels(channelsRef.current);
      setMatchedMessages([]);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();

    if (!trimmed) {
      setMatchedChannels(channelsRef.current);
      setMatchedMessages([]);
      setLoading(false);
      return;
    }

    // Immediate client-side channel filter while server message search loads
    const lower = trimmed.toLowerCase();
    setMatchedChannels(
      channelsRef.current.filter(
        (c) =>
          c.name.toLowerCase().includes(lower) ||
          c.slug.toLowerCase().includes(lower) ||
          c.description.toLowerCase().includes(lower)
      )
    );

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}`,
          { cache: "no-store" }
        );
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled) {
          setMatchedChannels(data.channels ?? []);
          setMatchedMessages(data.messages ?? []);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 160);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#111827]/35 px-4 pt-[10vh] backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global workspace search"
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_24px_64px_rgba(17,24,39,0.2)]"
      >
        <div className="flex items-center gap-2.5 border-b border-[#E5E7EB] px-4 py-3">
          <Search className="h-4.5 w-4.5 shrink-0 text-[#6B7280]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Search messages across all channels, or jump to #channel..."
            className="w-full bg-transparent text-[14.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="rounded p-1 text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#4B5563]"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <kbd className="font-mono-tabular hidden rounded border border-[#E5E7EB] bg-[#F8FAFC] px-1.5 py-0.5 text-[11px] text-[#6B7280] sm:inline-block">
            ESC
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {/* Channels Section */}
          {matchedChannels.length > 0 && (
            <div className="mb-2">
              <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Channels
              </div>
              {matchedChannels.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    onSelectChannel(ch.slug);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition hover:bg-[#EFF6FF]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F2F4F7] text-[#1D4ED8]">
                      <ChannelIcon icon={ch.icon} className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="font-display text-[13.5px] font-semibold text-[#111827]">
                        #{ch.name}
                      </div>
                      {ch.description && (
                        <div className="truncate text-[12px] text-[#6B7280]">
                          {ch.description}
                        </div>
                      )}
                    </div>
                  </div>
                  <span className="font-mono-tabular shrink-0 text-[11px] text-[#9CA3AF]">
                    {ch.messageCount} msgs
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Messages Section */}
          {query.trim().length > 0 && (
            <div className="mb-2">
              <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                <span>Messages</span>
                {loading && (
                  <span className="font-mono-tabular normal-case text-[#9CA3AF]">
                    Searching Neon...
                  </span>
                )}
              </div>

              {!loading && matchedMessages.length === 0 && (
                <p className="px-2.5 py-4 text-center text-[13px] text-[#6B7280]">
                  No messages matched &ldquo;{query.trim()}&rdquo;
                </p>
              )}

              {matchedMessages.map((hit) => (
                <button
                  key={hit.id}
                  type="button"
                  onClick={() => {
                    onJumpToMessage(hit);
                    onClose();
                  }}
                  className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-[#EFF6FF]"
                >
                  <AvatarBadge
                    name={hit.authorName}
                    color={hit.authorAvatarColor}
                    size="sm"
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[12.5px]">
                        <span className="font-semibold text-[#111827]">
                          {hit.authorName}
                        </span>
                        <span className="font-mono-tabular rounded bg-[#F2F4F7] px-1.5 py-0.5 text-[11px] text-[#1D4ED8]">
                          #{hit.channelSlug}
                        </span>
                        {hit.parentId && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] text-[#6B7280]">
                            <MessageSquare className="h-3 w-3" />
                            thread
                          </span>
                        )}
                      </div>
                      <span className="font-mono-tabular shrink-0 text-[11px] text-[#9CA3AF]">
                        {formatRelativeShort(hit.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[13px] text-[#4B5563]">
                      {stripMarkdown(hit.body)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Quick Actions */}
          <div className="border-t border-[#F3F4F6] pt-1.5">
            <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Quick Actions
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCreateChannel();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-[#374151] transition hover:bg-[#F8FAFC] hover:text-[#1D4ED8]"
            >
              <Plus className="h-4 w-4 text-[#1D4ED8]" />
              <span>Create a new channel</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenIdentity();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-[#374151] transition hover:bg-[#F8FAFC] hover:text-[#1D4ED8]"
            >
              <Users className="h-4 w-4 text-[#1D4ED8]" />
              <span>Switch persona, edit guest handle, or sign in</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. Identity Switcher, Guest Handle & Real Account Auth Modal
 * ========================================================================== */
const STATUS_EMOJIS = ["👋", "⚡", "🎧", "🎨", "🗄️", "☕", "🚀", "✨"];

export function IdentityAuthModal({
  open,
  currentUser,
  demoPersonas,
  onClose,
  onAuthChanged,
}: {
  open: boolean;
  currentUser: PublicUser;
  demoPersonas: PublicUser[];
  onClose: () => void;
  onAuthChanged: (user: PublicUser, roster: PublicUser[]) => void;
}) {
  const [tab, setTab] = useState<"personas" | "login" | "register">("personas");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Guest / Profile edit state
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [statusEmoji, setStatusEmoji] = useState(currentUser.statusEmoji);
  const [statusText, setStatusText] = useState(currentUser.statusText);
  const [presence, setPresence] = useState<PresenceStatus>(
    currentUser.presence
  );
  const [avatarColor, setAvatarColor] = useState(currentUser.avatarColor);

  // Login state
  const [loginId, setLoginId] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Register state
  const [regName, setRegName] = useState("");
  const [regHandle, setRegHandle] = useState("");
  const [regHandleTouched, setRegHandleTouched] = useState(false);
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regColor, setRegColor] = useState<string>(AVATAR_PALETTE[0]);

  useEffect(() => {
    if (open) {
      setError(null);
      setNotice(null);
      setDisplayName(currentUser.displayName);
      setStatusEmoji(currentUser.statusEmoji);
      setStatusText(currentUser.statusText);
      setPresence(currentUser.presence);
      setAvatarColor(currentUser.avatarColor);
    }
    // Only reset modal draft when opening or switching active user
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, currentUser.id]);

  if (!open) return null;

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!displayName.trim() || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          statusEmoji,
          statusText: statusText.trim(),
          presence,
          avatarColor,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not update profile");
        return;
      }
      onAuthChanged(data.user, data.roster);
      setNotice("Profile saved");
      setTimeout(() => onClose(), 350);
    } catch {
      setError("Network error updating profile");
    } finally {
      setBusy(false);
    }
  }

  async function handleSwitchPersona(userId: number) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/persona", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to switch persona");
        return;
      }
      onAuthChanged(data.user, data.roster);
      onClose();
    } catch {
      setError("Network error switching persona");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: loginId.trim(),
          password: loginPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid credentials");
        return;
      }
      onAuthChanged(data.user, data.roster);
      onClose();
    } catch {
      setError("Network error signing in");
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: regName.trim(),
          handle: regHandle.trim() || regName.trim(),
          email: regEmail.trim(),
          password: regPassword,
          avatarColor: regColor,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create account");
        return;
      }
      onAuthChanged(data.user, data.roster);
      onClose();
    } catch {
      setError("Network error creating account");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        onAuthChanged(data.user, data.roster);
        onClose();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/35 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="identity-modal-title"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_24px_64px_rgba(17,24,39,0.2)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
          <div className="flex items-center gap-3">
            <AvatarBadge
              name={currentUser.displayName}
              color={currentUser.avatarColor}
              size="md"
              presence={currentUser.presence}
              showPresence
            />
            <div>
              <h2
                id="identity-modal-title"
                className="font-display text-[16px] font-bold tracking-[-0.02em] text-[#111827]"
              >
                Workspace Identity
              </h2>
              <p className="font-mono-tabular text-[12px] text-[#6B7280]">
                Active: {currentUser.displayName} (@{currentUser.handle})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close identity modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[#E5E7EB] bg-[#F8FAFC] px-4 pt-2">
          {[
            { id: "personas" as const, label: "Guest & Personas", icon: Users },
            { id: "login" as const, label: "Sign In", icon: LogIn },
            { id: "register" as const, label: "Sign Up", icon: UserPlus },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError(null);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2 text-[13px] font-medium transition",
                  tab === item.id
                    ? "border-[#1D4ED8] text-[#1D4ED8]"
                    : "border-transparent text-[#6B7280] hover:text-[#111827]"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-5">
          {error && (
            <div className="mb-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12.5px] text-[#B91C1C]">
              {error}
            </div>
          )}
          {notice && (
            <div className="mb-4 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2 text-[12.5px] text-[#047857]">
              {notice}
            </div>
          )}

          {tab === "personas" && (
            <div className="space-y-5">
              {/* 1-Click Demo Persona Switcher */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    1-Click Demo Personas
                  </h3>
                  {!currentUser.isGuest && (
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      disabled={busy}
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[#DC2626] hover:underline"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Log out to Guest
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {demoPersonas.map((p) => {
                    const active = p.id === currentUser.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSwitchPersona(p.id)}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition",
                          active
                            ? "border-[#93C5FD] bg-[#EFF6FF]"
                            : "border-[#E5E7EB] bg-white hover:border-[#CBD5E1] hover:bg-[#F8FAFC]"
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <AvatarBadge
                            name={p.displayName}
                            color={p.avatarColor}
                            size="sm"
                            presence={p.presence}
                            showPresence
                          />
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-semibold text-[#111827]">
                              {p.displayName}
                            </div>
                            <div className="truncate text-[11px] text-[#6B7280]">
                              {p.roleTitle}
                            </div>
                          </div>
                        </div>
                        {active && (
                          <Check className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Customize Current Guest / Profile */}
              <form
                onSubmit={handleSaveProfile}
                className="space-y-3 border-t border-[#E5E7EB] pt-4"
              >
                <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  Customize Active Handle & Presence
                </h3>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="profile-display-name"
                      className="mb-1 block text-[12px] font-medium text-[#374151]"
                    >
                      Display Name
                    </label>
                    <input
                      id="profile-display-name"
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full rounded-lg border border-[#D1D5DB] bg-[#F8FAFC] px-3 py-1.5 text-[13.5px] text-[#111827] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="profile-presence"
                      className="mb-1 block text-[12px] font-medium text-[#374151]"
                    >
                      Presence
                    </label>
                    <select
                      id="profile-presence"
                      value={presence}
                      onChange={(e) =>
                        setPresence(e.target.value as PresenceStatus)
                      }
                      className="w-full rounded-lg border border-[#D1D5DB] bg-[#F8FAFC] px-3 py-1.5 text-[13.5px] text-[#111827] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                    >
                      <option value="online">Available (Online)</option>
                      <option value="focus">Focusing (Deep work)</option>
                      <option value="away">Away</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="profile-status-text"
                    className="mb-1 block text-[12px] font-medium text-[#374151]"
                  >
                    Status Note
                  </label>
                  <div className="flex gap-2">
                    <div className="flex items-center gap-0.5 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-1">
                      {STATUS_EMOJIS.slice(0, 5).map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => setStatusEmoji(em)}
                          className={cn(
                            "flex h-6 w-6 items-center justify-center rounded text-[13px]",
                            statusEmoji === em
                              ? "bg-white shadow-xs ring-1 ring-[#93C5FD]"
                              : "hover:bg-white"
                          )}
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                    <input
                      id="profile-status-text"
                      type="text"
                      value={statusText}
                      onChange={(e) => setStatusText(e.target.value)}
                      placeholder="Available"
                      className="min-w-0 flex-1 rounded-lg border border-[#D1D5DB] bg-[#F8FAFC] px-3 py-1.5 text-[13.5px] text-[#111827] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-[12px] font-medium text-[#374151]">
                    Monogram Color
                  </span>
                  <div className="flex items-center gap-2">
                    {AVATAR_PALETTE.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setAvatarColor(hex)}
                        aria-label={`Select color ${hex}`}
                        className={cn(
                          "h-6 w-6 rounded-md transition",
                          avatarColor === hex
                            ? "ring-2 ring-[#111827] ring-offset-2"
                            : "opacity-80 hover:opacity-100"
                        )}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-[13px] font-medium text-white transition hover:bg-[#1E40AF] disabled:opacity-50"
                  >
                    {busy ? "Saving..." : "Save Profile"}
                  </button>
                </div>
              </form>
            </div>
          )}

          {tab === "login" && (
            <form onSubmit={handleLogin} className="space-y-3.5">
              <p className="text-[13px] text-[#4B5563]">
                Sign in with your persistent Postgres account (or try a demo
                account like{" "}
                <code className="font-mono-tabular rounded bg-[#F3F4F6] px-1 py-0.5 text-[12px]">
                  maya@serverless.chat
                </code>{" "}
                /{" "}
                <code className="font-mono-tabular rounded bg-[#F3F4F6] px-1 py-0.5 text-[12px]">
                  serverless-demo-2026
                </code>
                ).
              </p>

              <div>
                <label
                  htmlFor="login-identifier"
                  className="mb-1 block text-[12.5px] font-medium text-[#374151]"
                >
                  Email or Handle
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  required
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="maya@serverless.chat or maya-lin"
                  className="w-full rounded-lg border border-[#D1D5DB] bg-[#F8FAFC] px-3 py-2 text-[14px] text-[#111827] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1 block text-[12.5px] font-medium text-[#374151]"
                >
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-[#D1D5DB] bg-[#F8FAFC] px-3 py-2 text-[14px] text-[#111827] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{busy ? "Signing in..." : "Sign In"}</span>
                </button>
              </div>
            </form>
          )}

          {tab === "register" && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <p className="text-[13px] text-[#4B5563]">
                Create a persistent account stored in Neon Postgres with signed
                HttpOnly session cookies.
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-display-name"
                    className="mb-1 block text-[12.5px] font-medium text-[#374151]"
                  >
                    Display Name
                  </label>
                  <input
                    id="reg-display-name"
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRegName(val);
                      if (!regHandleTouched) {
                        setRegHandle(
                          val
                            .toLowerCase()
                            .trim()
                            .replace(/[^a-z0-9]+/g, "-")
                            .replace(/^-+|-+$/g, "")
                            .slice(0, 32)
                        );
                      }
                    }}
                    placeholder="Elena Vance"
                    className="w-full rounded-lg border border-[#D1D5DB] bg-[#F8FAFC] px-3 py-2 text-[14px] text-[#111827] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="reg-handle"
                    className="mb-1 block text-[12.5px] font-medium text-[#374151]"
                  >
                    Handle
                  </label>
                  <input
                    id="reg-handle"
                    type="text"
                    required
                    value={regHandle}
                    onChange={(e) => {
                      setRegHandleTouched(true);
                      setRegHandle(e.target.value);
                    }}
                    placeholder="elena-vance"
                    className="w-full rounded-lg border border-[#D1D5DB] bg-[#F8FAFC] px-3 py-2 text-[14px] text-[#111827] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-email"
                  className="mb-1 block text-[12.5px] font-medium text-[#374151]"
                >
                  Email
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="elena@studio.dev"
                  className="w-full rounded-lg border border-[#D1D5DB] bg-[#F8FAFC] px-3 py-2 text-[14px] text-[#111827] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-password"
                  className="mb-1 block text-[12.5px] font-medium text-[#374151]"
                >
                  Password{" "}
                  <span className="font-normal text-[#9CA3AF]">
                    (min 6 chars)
                  </span>
                </label>
                <input
                  id="reg-password"
                  type="password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Create a secure password"
                  className="w-full rounded-lg border border-[#D1D5DB] bg-[#F8FAFC] px-3 py-2 text-[14px] text-[#111827] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <span className="mb-1.5 block text-[12px] font-medium text-[#374151]">
                  Avatar Accent
                </span>
                <div className="flex items-center gap-2">
                  {AVATAR_PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setRegColor(hex)}
                      aria-label={`Choose accent ${hex}`}
                      className={cn(
                        "h-6 w-6 rounded-md transition",
                        regColor === hex
                          ? "ring-2 ring-[#111827] ring-offset-2"
                          : "opacity-80 hover:opacity-100"
                      )}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{busy ? "Creating..." : "Create Account"}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
