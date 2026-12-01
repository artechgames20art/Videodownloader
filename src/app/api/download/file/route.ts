import { NextResponse } from "next/server";
import { createReadStream, existsSync, statSync } from "node:fs";
import { Readable } from "node:stream";
import { getJob, mimeForFile } from "@/lib/extractor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Parse a single `bytes=start-end` range. Returns null when unsatisfiable/invalid. */
function parseRange(header: string | null, size: number): { start: number; end: number } | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, rawStart, rawEnd] = match;
  if (rawStart === "" && rawEnd === "") return null;

  let start: number;
  let end: number;
  if (rawStart === "") {
    // Suffix form: last N bytes.
    const suffix = Number(rawEnd);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd === "" ? size - 1 : Number(rawEnd);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  if (start > end || start >= size) return null;
  return { start, end: Math.min(end, size - 1) };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id") ?? "";
  const job = getJob(id);

  if (!job) {
    return NextResponse.json({ ok: false, error: "Unknown download job." }, { status: 404 });
  }
  if (job.status !== "done" || !job.filepath) {
    return NextResponse.json({ ok: false, error: "File is not ready yet." }, { status: 409 });
  }
  if (!existsSync(job.filepath)) {
    return NextResponse.json({ ok: false, error: "File expired, please download again." }, { status: 410 });
  }

  const filename = job.filename ?? "video.mp4";
  const size = statSync(job.filepath).size;
  const ext = filename.includes(".") ? filename.split(".").pop() ?? "mp4" : "mp4";
  const encoded = encodeURIComponent(filename);

  const headers: Record<string, string> = {
    "Content-Type": mimeForFile(filename),
    "Content-Disposition": `attachment; filename="vidgrab.${ext}"; filename*=UTF-8''${encoded}`,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    // Advertise resumability so clients (and browsers) can retry large files.
    "Accept-Ranges": "bytes",
  };

  const range = parseRange(request.headers.get("range"), size);

  if (request.headers.get("range") && !range) {
    return new Response(null, {
      status: 416,
      headers: { ...headers, "Content-Range": `bytes */${size}` },
    });
  }

  if (range) {
    const chunkSize = range.end - range.start + 1;
    const stream = Readable.toWeb(
      createReadStream(job.filepath, { start: range.start, end: range.end }),
    ) as unknown as ReadableStream<Uint8Array>;
    return new Response(stream, {
      status: 206,
      headers: {
        ...headers,
        "Content-Range": `bytes ${range.start}-${range.end}/${size}`,
        "Content-Length": String(chunkSize),
      },
    });
  }

  const stream = Readable.toWeb(createReadStream(job.filepath)) as unknown as ReadableStream<Uint8Array>;
  return new Response(stream, {
    headers: { ...headers, "Content-Length": String(size) },
  });
}
