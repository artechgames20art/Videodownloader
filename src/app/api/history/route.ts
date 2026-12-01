import { NextResponse } from "next/server";
import { clearHistory, loadHistory } from "@/lib/history";
import { getSessionId } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const sessionId = await getSessionId(false);
  const { history, stats, persistent } = await loadHistory(sessionId);

  return NextResponse.json(
    {
      ok: true,
      persistent,
      items: history.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
      stats,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function DELETE() {
  const sessionId = await getSessionId(false);
  if (!sessionId) {
    // Nothing was ever recorded for this browser — that is a success, not an error.
    return NextResponse.json({ ok: true });
  }
  try {
    const cleared = await clearHistory(sessionId);
    return NextResponse.json({ ok: true, cleared });
  } catch (error) {
    console.error("[history] clear failed:", error);
    return NextResponse.json({ ok: false, error: "Could not clear history." }, { status: 500 });
  }
}
