CREATE TABLE "downloads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" text,
	"url" text NOT NULL,
	"platform" text NOT NULL,
	"title" text,
	"author" text,
	"thumbnail" text,
	"quality" text,
	"status" text DEFAULT 'analyzed' NOT NULL,
	"file_size" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "downloads_session_created_idx" ON "downloads" USING btree ("session_id","created_at");