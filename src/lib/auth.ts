import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { SignJWT, jwtVerify } from "jose";
import { getDb } from "@/db";
import { chatUsers, type ChatUserRow } from "@/db/schema";
import type { PublicUser } from "@/lib/types";

export const SESSION_COOKIE_NAME = "sc_session";
export const DEFAULT_GUEST_HANDLE = "alex-kim";

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET ||
    "serverless-chat-dev-fallback-secret-change-in-production";
  return new TextEncoder().encode(secret);
}

export function toPublicUser(row: ChatUserRow): PublicUser {
  return {
    id: row.id,
    handle: row.handle,
    displayName: row.displayName,
    roleTitle: row.roleTitle,
    avatarColor: row.avatarColor,
    statusEmoji: row.statusEmoji,
    statusText: row.statusText,
    presence: row.presence,
    isDemo: row.isDemo,
    isGuest: row.isGuest,
    lastSeenAt: row.lastSeenAt.toISOString(),
  };
}

export async function signSessionToken(userId: number): Promise<string> {
  return new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<{ uid: number } | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (typeof payload.uid === "number" && Number.isInteger(payload.uid)) {
      return { uid: payload.uid };
    }
    return null;
  } catch {
    return null;
  }
}

export async function setSessionCookie(userId: number): Promise<void> {
  const token = await signSessionToken(userId);
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getDefaultGuestUser(): Promise<ChatUserRow> {
  const db = getDb();
  const existing = await db
    .select()
    .from(chatUsers)
    .where(eq(chatUsers.handle, DEFAULT_GUEST_HANDLE))
    .limit(1);

  if (existing[0]) {
    return existing[0];
  }

  await db
    .insert(chatUsers)
    .values({
      handle: DEFAULT_GUEST_HANDLE,
      displayName: "Alex Kim",
      roleTitle: "Guest Visitor",
      avatarColor: "#1D4ED8",
      statusEmoji: "👋",
      statusText: "Exploring workspace",
      presence: "online",
      isDemo: true,
      isGuest: true,
    })
    .onConflictDoNothing({ target: chatUsers.handle });

  const created = await db
    .select()
    .from(chatUsers)
    .where(eq(chatUsers.handle, DEFAULT_GUEST_HANDLE))
    .limit(1);

  return created[0];
}

export async function resolveCurrentUser(): Promise<ChatUserRow> {
  const db = getDb();
  const store = await cookies();
  const rawToken = store.get(SESSION_COOKIE_NAME)?.value;

  if (rawToken) {
    const parsed = await verifySessionToken(rawToken);
    if (parsed) {
      const found = await db
        .select()
        .from(chatUsers)
        .where(eq(chatUsers.id, parsed.uid))
        .limit(1);
      if (found[0]) {
        return found[0];
      }
    }
  }

  return getDefaultGuestUser();
}
