import { cn } from "@/lib/utils";

interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className }: BrandLogoProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn("h-7 w-7 shrink-0", className)}
    >
      <rect width="32" height="32" rx="8" fill="#1D4ED8" />
      <path
        d="M7.5 10.2C7.5 8.71 8.71 7.5 10.2 7.5H21.8C23.29 7.5 24.5 8.71 24.5 10.2V18.6C24.5 20.09 23.29 21.3 21.8 21.3H14.6L9.65 24.95C8.97 25.45 7.5 24.96 7.5 24.11V10.2Z"
        fill="#FFFFFF"
        fillOpacity="0.16"
      />
      <path
        d="M17.35 8.9L11.5 16.5H15.85L14.65 23.1L20.5 15.5H16.15L17.35 8.9Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}
