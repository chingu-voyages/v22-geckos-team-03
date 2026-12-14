import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#F7F8FA] px-4 text-center">
      <div className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-8 shadow-xs">
        <div className="mb-4 flex justify-center">
          <BrandLogo className="h-10 w-10" />
        </div>
        <p className="font-mono-tabular text-xs font-semibold uppercase tracking-widest text-[#1D4ED8]">
          404 · Channel not found
        </p>
        <h1 className="mt-2 font-display text-2xl font-bold tracking-[-0.02em] text-[#111827]">
          This room doesn&apos;t exist yet
        </h1>
        <p className="mt-2 text-sm text-[#4B5563]">
          Head back to #general or create a new channel from the sidebar.
        </p>
        <Link
          href="/c/general"
          className="mt-5 inline-flex items-center justify-center rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1E40AF]"
        >
          Return to #general
        </Link>
      </div>
    </main>
  );
}
