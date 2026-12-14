"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronRight,
  MessageSquare,
  Pencil,
  Pin,
  Trash2,
  X,
} from "lucide-react";
import { AvatarBadge } from "@/components/avatar-badge";
import { CodeBlock } from "@/components/code-block";
import { PollCard } from "@/components/poll-card";
import { RichText } from "@/components/rich-text";
import type { ChatMessageDTO } from "@/lib/types";
import {
  cn,
  formatRelativeShort,
  formatTimeReadable,
  formatTimeShort,
} from "@/lib/utils";

const BAR_EMOJIS = ["👍", "❤️", "🚀", "👀"] as const;

interface MessageItemProps {
  message: ChatMessageDTO;
  currentUserId: number;
  grouped?: boolean;
  inThread?: boolean;
  isHydrated?: boolean;
  isHighlighted?: boolean;
  isEditing?: boolean;
  knownChannelSlugs?: Set<string>;
  onSelectChannelSlug?: (slug: string) => void;
  onToggleReaction: (messageId: number, emoji: string) => void;
  onOpenThread?: (message: ChatMessageDTO) => void;
  onTogglePin?: (message: ChatMessageDTO) => void;
  onStartEdit?: (messageId: number) => void;
  onCancelEdit?: () => void;
  onSaveEdit: (messageId: number, newBody: string) => Promise<void>;
  onDelete: (messageId: number) => Promise<void>;
  onVotePoll: (messageId: number, optionIndex: number) => void;
}

export function MessageItem({
  message,
  currentUserId,
  grouped = false,
  inThread = false,
  isHydrated = false,
  isHighlighted = false,
  isEditing = false,
  knownChannelSlugs,
  onSelectChannelSlug,
  onToggleReaction,
  onOpenThread,
  onTogglePin,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDelete,
  onVotePoll,
}: MessageItemProps) {
  const [editDraft, setEditDraft] = useState(message.body);
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const editInputRef = useRef<HTMLTextAreaElement | null>(null);

  const isOwn = message.author.id === currentUserId;
  const canEdit = isOwn && (message.kind === "text" || message.kind === "code");

  useEffect(() => {
    if (isEditing) {
      setEditDraft(message.body);
      requestAnimationFrame(() => {
        editInputRef.current?.focus();
        editInputRef.current?.setSelectionRange(
          message.body.length,
          message.body.length
        );
      });
    }
  }, [isEditing, message.body]);

  if (message.kind === "system") {
    return (
      <div
        id={`msg-${message.id}`}
        className="my-2 flex items-center gap-3 px-4 py-1 text-[12.5px] text-[#6B7280] sm:px-6"
      >
        <span className="h-px flex-1 bg-[#E5E7EB]" />
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-0.5 text-[12px]">
          <span className="font-medium text-[#374151]">
            {message.author.displayName}
          </span>
          <span>{message.body}</span>
        </span>
        <span className="h-px flex-1 bg-[#E5E7EB]" />
      </div>
    );
  }

  async function submitEdit() {
    const trimmed = editDraft.trim();
    if (!trimmed) return;
    if (trimmed === message.body) {
      onCancelEdit?.();
      return;
    }
    setSavingEdit(true);
    try {
      await onSaveEdit(message.id, trimmed);
    } finally {
      setSavingEdit(false);
    }
  }

  const isAction = Boolean(message.metadata?.isAction);

  return (
    <article
      id={`msg-${message.id}`}
      data-testid={`message-${message.id}`}
      className={cn(
        "group relative px-4 transition-colors sm:px-6",
        grouped ? "py-1" : "pt-3.5 pb-1.5",
        message.isPinned && !inThread
          ? "bg-[#FFFBEB]/65 hover:bg-[#FFFBEB]"
          : "hover:bg-[#F8FAFC]",
        isHighlighted && "bg-[#EFF6FF] ring-1 ring-inset ring-[#BFDBFE]",
        message.optimistic && "opacity-75"
      )}
    >
      {/* Floating Hover / Focus Action Bar */}
      {!message.optimistic && !isEditing && (
        <div
          className={cn(
            "pointer-events-auto absolute -top-3.5 right-4 z-20 flex items-center gap-0.5 rounded-lg border border-[#E5E7EB] bg-white p-0.5 shadow-[0_2px_8px_rgba(17,24,39,0.08)] transition-opacity sm:right-6",
            "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
          )}
          role="toolbar"
          aria-label="Message actions"
        >
          {BAR_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onToggleReaction(message.id, emoji)}
              title={`React ${emoji}`}
              aria-label={`React ${emoji}`}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[14px] transition hover:bg-[#F3F4F6] active:scale-95"
            >
              {emoji}
            </button>
          ))}

          <span className="mx-0.5 h-4 w-px bg-[#E5E7EB]" />

          {!inThread && onOpenThread && (
            <button
              type="button"
              onClick={() => onOpenThread(message)}
              title="Reply in thread"
              aria-label="Reply in thread"
              className="flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-[#4B5563] transition hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reply</span>
            </button>
          )}

          {!inThread && onTogglePin && (
            <button
              type="button"
              onClick={() => onTogglePin(message)}
              title={message.isPinned ? "Unpin message" : "Pin message"}
              aria-label={message.isPinned ? "Unpin message" : "Pin message"}
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-md transition",
                message.isPinned
                  ? "bg-[#FFFBEB] text-[#D97706] hover:bg-[#FEF3C7]"
                  : "text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
              )}
            >
              <Pin className="h-3.5 w-3.5" />
            </button>
          )}

          {canEdit && onStartEdit && (
            <button
              type="button"
              onClick={() => onStartEdit(message.id)}
              title="Edit message"
              aria-label="Edit message"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[#4B5563] transition hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}

          {isOwn && (
            <button
              type="button"
              onClick={() => {
                if (confirmDelete) {
                  setConfirmDelete(false);
                  void onDelete(message.id);
                } else {
                  setConfirmDelete(true);
                  setTimeout(() => setConfirmDelete(false), 3000);
                }
              }}
              title={
                confirmDelete ? "Click again to confirm delete" : "Delete message"
              }
              aria-label={
                confirmDelete ? "Confirm delete message" : "Delete message"
              }
              className={cn(
                "flex h-7 items-center justify-center rounded-md px-1.5 text-[11px] font-medium transition",
                confirmDelete
                  ? "bg-[#FEF2F2] text-[#DC2626] hover:bg-[#FEE2E2]"
                  : "w-7 text-[#4B5563] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
              )}
            >
              {confirmDelete ? (
                <span>Delete?</span>
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>
      )}

      {/* Pinned micro-banner */}
      {message.isPinned && !inThread && !grouped && (
        <div className="mb-1 ml-[48px] flex items-center gap-1.5 text-[11px] font-medium text-[#B45309]">
          <Pin className="h-3 w-3 fill-[#D97706] text-[#D97706]" />
          <span>Pinned to channel</span>
        </div>
      )}

      <div className="flex items-start gap-3">
        {/* Left Avatar or Hover Timestamp Gutter */}
        <div className="w-9 shrink-0 pt-0.5">
          {grouped ? (
            <span
              suppressHydrationWarning
              className="font-mono-tabular block pt-1 text-right text-[11px] text-[#9CA3AF] opacity-0 transition-opacity group-hover:opacity-100"
            >
              {formatTimeShort(message.createdAt, !isHydrated)}
            </span>
          ) : (
            <AvatarBadge
              name={message.author.displayName}
              color={message.author.avatarColor}
              size="md"
              presence={message.author.presence}
              showPresence
            />
          )}
        </div>

        {/* Message Body Column */}
        <div className="min-w-0 flex-1">
          {!grouped && (
            <div className="mb-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-[14.5px] font-semibold tracking-[-0.01em] text-[#111827]">
                {message.author.displayName}
              </span>
              <span className="font-mono-tabular text-[11.5px] text-[#6B7280]">
                @{message.author.handle}
              </span>
              {message.author.isGuest && (
                <span className="rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#6B7280]">
                  Guest
                </span>
              )}
              <time
                dateTime={message.createdAt}
                suppressHydrationWarning
                title={
                  isHydrated
                    ? new Date(message.createdAt).toLocaleString()
                    : message.createdAt
                }
                className="font-mono-tabular text-[11.5px] text-[#6B7280]"
              >
                {formatTimeReadable(message.createdAt, !isHydrated)}
              </time>
              {message.editedAt && (
                <span className="font-mono-tabular text-[11px] text-[#9CA3AF]">
                  (edited)
                </span>
              )}
            </div>
          )}

          {/* Inline Editor or Rendered Content */}
          {isEditing ? (
            <div className="mt-1 rounded-xl border border-[#93C5FD] bg-white p-2 shadow-xs">
              <textarea
                ref={editInputRef}
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    onCancelEdit?.();
                  } else if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void submitEdit();
                  }
                }}
                rows={Math.min(6, Math.max(2, editDraft.split("\n").length))}
                className="w-full resize-none bg-transparent text-[14.5px] leading-[1.5] text-[#111827] focus:outline-none"
                aria-label="Edit message content"
              />
              <div className="mt-2 flex items-center justify-between border-t border-[#F3F4F6] pt-2">
                <span className="font-mono-tabular text-[11px] text-[#6B7280]">
                  Esc to cancel · Enter to save
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onCancelEdit?.()}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[12px] font-medium text-[#4B5563] hover:bg-[#F9FAFB]"
                  >
                    <X className="h-3.5 w-3.5" />
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingEdit || !editDraft.trim()}
                    onClick={() => void submitEdit()}
                    className="inline-flex items-center gap-1 rounded-md bg-[#1D4ED8] px-2.5 py-1 text-[12px] font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {savingEdit ? "Saving..." : "Save changes"}
                  </button>
                </div>
              </div>
            </div>
          ) : message.kind === "code" ? (
            <CodeBlock
              code={message.body}
              language={message.metadata?.language}
              filename={message.metadata?.filename}
            />
          ) : message.kind === "poll" && message.poll ? (
            <PollCard
              messageId={message.id}
              poll={message.poll}
              onVote={onVotePoll}
              disabled={Boolean(message.optimistic)}
            />
          ) : isAction ? (
            <p className="text-[14.5px] italic text-[#4B5563]">
              <span className="font-medium text-[#111827]">
                {message.author.displayName}
              </span>{" "}
              {message.body}
            </p>
          ) : (
            <div className="flex flex-wrap items-baseline gap-1.5">
              <RichText
                text={message.body}
                knownChannelSlugs={knownChannelSlugs}
                onSelectChannelSlug={onSelectChannelSlug}
              />
              {grouped && message.editedAt && (
                <span className="font-mono-tabular text-[11px] text-[#9CA3AF]">
                  (edited)
                </span>
              )}
            </div>
          )}

          {/* Reaction Pills */}
          {message.reactions.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {message.reactions.map((reaction) => (
                <button
                  key={reaction.emoji}
                  type="button"
                  aria-pressed={reaction.reactedByMe}
                  title={reaction.userNames.join(", ")}
                  onClick={() => onToggleReaction(message.id, reaction.emoji)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[12.5px] transition active:scale-95",
                    reaction.reactedByMe
                      ? "border-[#93C5FD] bg-[#EFF6FF] font-medium text-[#1D4ED8]"
                      : "border-[#E5E7EB] bg-white text-[#374151] hover:border-[#D1D5DB] hover:bg-[#F9FAFB]"
                  )}
                >
                  <span className="leading-none">{reaction.emoji}</span>
                  <span className="font-mono-tabular text-[11.5px]">
                    {reaction.count}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Inline Thread Counter Bar */}
          {!inThread && message.replyCount > 0 && onOpenThread && (
            <button
              type="button"
              onClick={() => onOpenThread(message)}
              data-testid={`thread-trigger-${message.id}`}
              className="mt-2 inline-flex items-center gap-2 rounded-lg border border-transparent px-2 py-1 -ml-2 text-[12.5px] transition hover:border-[#E5E7EB] hover:bg-white"
            >
              <span className="flex -space-x-1">
                {message.replyAuthors.map((ra) => (
                  <AvatarBadge
                    key={ra.id}
                    name={ra.displayName}
                    color={ra.avatarColor}
                    size="xs"
                    className="ring-2 ring-white"
                  />
                ))}
              </span>
              <span className="font-semibold text-[#1D4ED8]">
                {message.replyCount}{" "}
                {message.replyCount === 1 ? "reply" : "replies"}
              </span>
              {message.latestReplyAt && isHydrated && (
                <span className="font-mono-tabular text-[11.5px] text-[#6B7280]">
                  Last reply {formatRelativeShort(message.latestReplyAt)}
                </span>
              )}
              <ChevronRight className="h-3.5 w-3.5 text-[#9CA3AF]" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
