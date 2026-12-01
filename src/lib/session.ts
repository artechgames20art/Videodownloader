import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE = "vg_sid";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * History used to be one global list shared by every visitor: anyone could read
 * other people's links and one DELETE wiped the table. Each browser now gets an
 * opaque session id and only ever sees its own rows.
 */
export async function getSessionId(create = false): Promise<string | null> {
  const store = await cookies();
  const existing = store.get(SESSION_COOKIE)?.value;
  if (existing && UUID_RE.test(existing)) return existing;
  if (!create) return null;

  const id = randomUUID();
  store.set(SESSION_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  return id;
}

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}
