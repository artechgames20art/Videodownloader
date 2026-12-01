import { NextResponse } from "next/server";
import { deleteHistoryRecord } from "@/lib/history";
import { getSessionId, isUuid } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  // A malformed id used to reach Postgres and surface a raw SQL error.
  if (!isUuid(id)) {
    return NextResponse.json({ ok: false, error: "Invalid history id." }, { status: 400 });
  }

  const sessionId = await getSessionId(false);
  if (!sessionId) {
    return NextResponse.json({ ok: false, error: "Nothing to delete." }, { status: 404 });
  }

  try {
    const deleted = await deleteHistoryRecord(id, sessionId);
    if (!deleted) {
      return NextResponse.json({ ok: false, error: "History item not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[history] delete failed:", error);
    return NextResponse.json({ ok: false, error: "Could not delete item." }, { status: 500 });
  }
}
