"use client";

import { BarChart3, CheckCircle2, Circle } from "lucide-react";
import type { PollSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PollCardProps {
  messageId: number;
  poll: PollSummary;
  onVote: (messageId: number, optionIndex: number) => void;
  disabled?: boolean;
}

export function PollCard({
  messageId,
  poll,
  onVote,
  disabled = false,
}: PollCardProps) {
  return (
    <div
      className="mt-1.5 max-w-xl rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3.5"
      data-testid={`poll-card-${messageId}`}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8]">
          <BarChart3 className="h-3.5 w-3.5" />
          <span>Live Poll</span>
        </div>
        <span className="font-mono-tabular text-[11px] text-[#6B7280]">
          {poll.totalVotes} {poll.totalVotes === 1 ? "vote" : "votes"}
        </span>
      </div>

      <p className="mb-3 font-display text-[15px] font-semibold leading-snug text-[#111827]">
        {poll.question}
      </p>

      <div className="space-y-1.5">
        {poll.options.map((option) => (
          <button
            key={option.index}
            type="button"
            disabled={disabled}
            onClick={() => onVote(messageId, option.index)}
            data-testid={`poll-option-${messageId}-${option.index}`}
            className={cn(
              "group relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-lg border px-3 py-2 text-left transition",
              option.votedByMe
                ? "border-[#93C5FD] bg-white shadow-[0_1px_2px_rgba(29,78,216,0.06)]"
                : "border-[#E5E7EB] bg-white hover:border-[#CBD5E1] hover:bg-[#FFFFFF]"
            )}
          >
            {/* Proportional Swiss fill bar */}
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-y-0 left-0 transition-all duration-300",
                option.votedByMe ? "bg-[#EFF6FF]" : "bg-[#F3F4F6]/80"
              )}
              style={{ width: `${option.percentage}%` }}
            />

            <span className="relative z-10 flex min-w-0 items-center gap-2 text-[13.5px] font-medium text-[#111827]">
              {option.votedByMe ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
              ) : (
                <Circle className="h-4 w-4 shrink-0 text-[#9CA3AF] group-hover:text-[#1D4ED8]" />
              )}
              <span className="break-words">{option.label}</span>
            </span>

            <span className="font-mono-tabular relative z-10 flex shrink-0 items-center gap-2 whitespace-nowrap text-[12px]">
              <span className="text-[#6B7280]">
                {option.votes} {option.votes === 1 ? "vote" : "votes"}
              </span>
              <span
                className={cn(
                  "min-w-[34px] text-right font-semibold",
                  option.votedByMe ? "text-[#1D4ED8]" : "text-[#374151]"
                )}
              >
                {option.percentage}%
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
