"use client";

import { useMemo, useRef, useState } from "react";
import { BarChart3, Code2, SendHorizontal, Slash } from "lucide-react";
import { SLASH_COMMANDS } from "@/lib/slash";
import { cn } from "@/lib/utils";

interface MessageComposerProps {
  placeholder: string;
  onSend: (body: string) => Promise<string | null>;
  onEditLastMessage?: () => void;
  compact?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}

export function MessageComposer({
  placeholder,
  onSend,
  onEditLastMessage,
  compact = false,
  disabled = false,
  ariaLabel = "Message composer",
}: MessageComposerProps) {
  const [value, setValue] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeCmdIdx, setActiveCmdIdx] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Show slash palette only while typing the command token (before first space/newline)
  const slashQuery = useMemo(() => {
    if (!value.startsWith("/")) return null;
    if (value.includes(" ") || value.includes("\n")) return null;
    return value.toLowerCase();
  }, [value]);

  const matchingCommands = useMemo(() => {
    if (slashQuery === null) return [];
    return SLASH_COMMANDS.filter((c) => c.command.startsWith(slashQuery));
  }, [slashQuery]);

  const showSlashPopover = matchingCommands.length > 0;

  function insertTemplate(template: string) {
    setValue(template);
    setError(null);
    setActiveCmdIdx(0);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(template.length, template.length);
    });
  }

  async function handleSubmit() {
    const raw = value.trim();
    if (!raw || sending || disabled) return;

    setSending(true);
    setError(null);
    try {
      const errMsg = await onSend(raw);
      if (errMsg) {
        setError(errMsg);
      } else {
        setValue("");
        if (textareaRef.current) {
          textareaRef.current.style.height = "auto";
        }
      }
    } finally {
      setSending(false);
    }
  }

  function handleChange(next: string) {
    setValue(next);
    if (error) setError(null);
    setActiveCmdIdx(0);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(
        180,
        textareaRef.current.scrollHeight
      )}px`;
    }
  }

  return (
    <div
      className={cn(
        "relative border-t border-[#E5E7EB] bg-white",
        compact ? "px-3.5 py-3" : "px-4 py-3 sm:px-6"
      )}
    >
      {/* Slash Command Autocomplete Popover */}
      {showSlashPopover && (
        <div
          className="absolute right-4 bottom-full left-4 z-30 mb-2 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white shadow-[0_12px_32px_rgba(17,24,39,0.12)] sm:right-6 sm:left-6"
          role="listbox"
          aria-label="Slash commands"
        >
          <div className="flex items-center justify-between border-b border-[#F3F4F6] bg-[#F8FAFC] px-3 py-1.5">
            <span className="font-mono-tabular text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
              Slash Commands
            </span>
            <span className="font-mono-tabular text-[11px] text-[#9CA3AF]">
              Tab or Click to insert
            </span>
          </div>
          <div className="divide-y divide-[#F3F4F6]">
            {matchingCommands.map((cmd, idx) => (
              <button
                key={cmd.command}
                type="button"
                role="option"
                aria-selected={idx === activeCmdIdx}
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertTemplate(cmd.template);
                }}
                className={cn(
                  "flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition",
                  idx === activeCmdIdx ? "bg-[#EFF6FF]" : "hover:bg-[#F8FAFC]"
                )}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-[13px] font-semibold text-[#1D4ED8]">
                      {cmd.command}
                    </span>
                    <span className="truncate font-mono-tabular text-[11.5px] text-[#6B7280]">
                      {cmd.usage}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#4B5563]">
                    {cmd.description}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="mb-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-[12.5px] text-[#B91C1C]">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-[#D1D5DB] bg-[#F8FAFC] transition focus-within:border-[#1D4ED8] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1D4ED8]/15">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => handleChange(e.target.value)}
          onKeyDown={(e) => {
            if (showSlashPopover) {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveCmdIdx((prev) => (prev + 1) % matchingCommands.length);
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveCmdIdx(
                  (prev) =>
                    (prev - 1 + matchingCommands.length) %
                    matchingCommands.length
                );
                return;
              }
              if (e.key === "Tab") {
                e.preventDefault();
                insertTemplate(matchingCommands[activeCmdIdx].template);
                return;
              }
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                value.trim() !== "/shrug"
              ) {
                e.preventDefault();
                insertTemplate(matchingCommands[activeCmdIdx].template);
                return;
              }
            }

            if (
              e.key === "ArrowUp" &&
              value.length === 0 &&
              onEditLastMessage
            ) {
              e.preventDefault();
              onEditLastMessage();
              return;
            }

            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void handleSubmit();
            }
          }}
          rows={1}
          disabled={disabled}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className="block max-h-[180px] min-h-[42px] w-full resize-none bg-transparent px-3.5 pt-2.5 pb-1.5 text-[14.5px] leading-[1.5] text-[#111827] placeholder:truncate placeholder:text-[#9CA3AF] focus:outline-none"
        />

        <div className="flex items-center justify-between gap-2 px-2.5 pb-2">
          <div className="flex items-center gap-1">
            {!compact && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    insertTemplate(
                      '/poll "Question?" "Option 1" "Option 2" "Option 3"'
                    )
                  }
                  title="Insert /poll command"
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium text-[#4B5563] transition hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  <span>/poll</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertTemplate("/code ts\n")}
                  title="Insert /code block"
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium text-[#4B5563] transition hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>/code</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertTemplate("/")}
                  title="Browse slash commands"
                  className="hidden items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium text-[#6B7280] transition hover:bg-[#F3F4F6] hover:text-[#111827] sm:inline-flex"
                >
                  <Slash className="h-3 w-3" />
                  <span>Commands</span>
                </button>
              </>
            )}
            {compact && (
              <span className="font-mono-tabular pl-1 text-[11px] text-[#9CA3AF]">
                Enter to reply · /code /shrug
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {!compact && (
              <span className="hidden font-mono-tabular text-[11px] text-[#9CA3AF] md:inline">
                Enter send · Shift+Enter newline · ↑ edit
              </span>
            )}
            <button
              type="button"
              disabled={!value.trim() || sending || disabled}
              onClick={() => void handleSubmit()}
              aria-label="Send message"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 text-[12.5px] font-medium text-white shadow-xs transition hover:bg-[#1E40AF] active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-[#CBD5E1]"
            >
              <span>{sending ? "Sending" : "Send"}</span>
              <SendHorizontal className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
