import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  channels,
  chatUsers,
  messageReactions,
  messages,
  pollVotes,
} from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const [usersRes, channelsRes, messagesRes, reactionsRes, votesRes] =
      await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(chatUsers),
        db.select({ count: sql<number>`count(*)::int` }).from(channels),
        db.select({ count: sql<number>`count(*)::int` }).from(messages),
        db.select({ count: sql<number>`count(*)::int` }).from(messageReactions),
        db.select({ count: sql<number>`count(*)::int` }).from(pollVotes),
      ]);

    return NextResponse.json({
      ok: true,
      counts: {
        users: usersRes[0]?.count ?? 0,
        channels: channelsRes[0]?.count ?? 0,
        messages: messagesRes[0]?.count ?? 0,
        reactions: reactionsRes[0]?.count ?? 0,
        pollVotes: votesRes[0]?.count ?? 0,
      },
    });
  } catch (err) {
    console.error("Health check failed:", err);
    return NextResponse.json(
      { ok: false, error: "Database unavailable" },
      { status: 500 }
    );
  }
}
