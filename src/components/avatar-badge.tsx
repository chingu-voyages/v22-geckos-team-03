import type { PresenceStatus } from "@/db/schema";
import { cn, getInitials } from "@/lib/utils";

interface AvatarBadgeProps {
  name: string;
  color: string;
  size?: "xs" | "sm" | "md" | "lg";
  presence?: PresenceStatus;
  showPresence?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  xs: "h-5 w-5 rounded-[6px] text-[10px]",
  sm: "h-7 w-7 rounded-[8px] text-[11px]",
  md: "h-9 w-9 rounded-[9px] text-[13px]",
  lg: "h-11 w-11 rounded-[11px] text-[15px]",
};

const PRESENCE_DOT_COLORS: Record<PresenceStatus, string> = {
  online: "bg-[#10B981]",
  focus: "bg-[#D97706]",
  away: "bg-[#9CA3AF]",
};

export function AvatarBadge({
  name,
  color,
  size = "md",
  presence = "online",
  showPresence = false,
  className,
}: AvatarBadgeProps) {
  const initials = getInitials(name);

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 select-none items-center justify-center font-display font-semibold tracking-tight text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]",
        SIZE_CLASSES[size],
        className
      )}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      {initials}
      {showPresence && (
        <span
          className={cn(
            "absolute -right-0.5 -bottom-0.5 block rounded-full ring-2 ring-white",
            size === "sm" ? "h-2 w-2" : "h-2.5 w-2.5",
            PRESENCE_DOT_COLORS[presence]
          )}
        />
      )}
    </span>
  );
}
