import { NextResponse } from "next/server";
import {
  clearSessionCookie,
  getDefaultGuestUser,
  toPublicUser,
} from "@/lib/auth";
import { listRosterUsers } from "@/lib/chat-queries";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    await clearSessionCookie();
    const [guest, roster] = await Promise.all([
      getDefaultGuestUser(),
      listRosterUsers(),
    ]);
    return NextResponse.json({
      user: toPublicUser(guest),
      roster,
    });
  } catch (err) {
    console.error("POST /api/auth/logout error:", err);
    return NextResponse.json(
      { error: "Failed to log out" },
      { status: 500 }
    );
  }
}
