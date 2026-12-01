import { bigint, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const downloads = pgTable(
  "downloads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** Opaque per-browser id: history is scoped, never global. */
    sessionId: text("session_id"),
    url: text("url").notNull(),
    platform: text("platform").notNull(),
    title: text("title"),
    author: text("author"),
    thumbnail: text("thumbnail"),
    quality: text("quality"),
    status: text("status").notNull().default("analyzed"),
    fileSize: bigint("file_size", { mode: "number" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Every history read filters by session and sorts by created_at.
    index("downloads_session_created_idx").on(table.sessionId, table.createdAt),
  ],
);

export type DownloadRow = typeof downloads.$inferSelect;
export type NewDownloadRow = typeof downloads.$inferInsert;
