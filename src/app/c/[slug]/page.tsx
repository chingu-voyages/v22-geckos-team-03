import { notFound } from "next/navigation";
import { ChatWorkspace } from "@/components/chat-workspace";
import { resolveCurrentUser } from "@/lib/auth";
import { getWorkspaceBootstrap } from "@/lib/chat-queries";

export const dynamic = "force-dynamic";

export default async function ChannelPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ thread?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const parsedThreadId =
    sp.thread && /^\d+$/.test(sp.thread) ? Number(sp.thread) : null;

  const currentUser = await resolveCurrentUser();
  const bootstrap = await getWorkspaceBootstrap(
    slug.toLowerCase(),
    currentUser,
    parsedThreadId
  );

  if (!bootstrap) {
    notFound();
  }

  return <ChatWorkspace initialData={bootstrap} />;
}
