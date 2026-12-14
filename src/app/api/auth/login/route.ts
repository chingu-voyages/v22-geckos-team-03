import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { eq, or } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { chatUsers } from "@/db/schema";
import { setSessionCookie, toPublicUser } from "@/lib/auth";
import { listRosterUsers } from "@/lib/chat-queries";

export const dynamic = "force-dynamic";

const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Email or handle is required"),
  password: z.string().min(1, "Password is required"),
});

export async function POST(request: Request) {
  try {
    const json = await request.json();
    const parsed = loginSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid login input" },
        { status: 400 }
      );
    }

    const idNorm = parsed.data.identifier.trim().toLowerCase().replace(/^@/, "");
    const db = getDb();

    const found = await db
      .select()
      .from(chatUsers)
      .where(or(eq(chatUsers.email, idNorm), eq(chatUsers.handle, idNorm)))
      .limit(1);

    const user = found[0];
    if (!user || !user.passwordHash) {
      return NextResponse.json(
        { error: "Invalid email/handle or password" },
        { status: 401 }
      );
    }

    const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!ok) {
      return NextResponse.json(
        { error: "Invalid email/handle or password" },
        { status: 401 }
      );
    }

    const [updated] = await db
      .update(chatUsers)
      .set({ lastSeenAt: new Date(), presence: "online" })
      .where(eq(chatUsers.id, user.id))
      .returning();

    await setSessionCookie(updated.id);
    const roster = await listRosterUsers();
    return NextResponse.json({ user: toPublicUser(updated), roster });
  } catch (err) {
    console.error("POST /api/auth/login error:", err);
    return NextResponse.json(
      { error: "Failed to sign in" },
      { status: 500 }
    );
  }
}
