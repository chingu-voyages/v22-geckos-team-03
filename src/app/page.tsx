import { ChatWorkspace } from "@/components/chat-workspace";
import { resolveCurrentUser } from "@/lib/auth";
import { getWorkspaceBootstrap } from "@/lib/chat-queries";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ thread?: string }>;
}) {
  const sp = await searchParams;
  const parsedThreadId =
    sp.thread && /^\d+$/.test(sp.thread) ? Number(sp.thread) : null;

  const currentUser = await resolveCurrentUser();
  const bootstrap = await getWorkspaceBootstrap(
    "general",
    currentUser,
    parsedThreadId
  );

  if (!bootstrap) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#F7F8FA] p-6">
        <div className="max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center shadow-xs">
          <h1 className="font-display text-lg font-bold text-[#111827]">
            Workspace initializing
          </h1>
          <p className="mt-2 text-sm text-[#4B5563]">
            No channels were found yet. Run{" "}
            <code className="font-mono-tabular rounded bg-[#F3F4F6] px-1.5 py-0.5 text-xs">
              pnpm db:seed
            </code>{" "}
            to seed the database.
          </p>
        </div>
      </main>
    );
  }

  return <ChatWorkspace initialData={bootstrap} />;
}
