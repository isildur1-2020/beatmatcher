CREATE TABLE "matchups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"left_track_id" uuid NOT NULL,
	"right_track_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "matchups_distinct_tracks_check" CHECK ("matchups"."left_track_id" <> "matchups"."right_track_id")
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"data" jsonb NOT NULL,
	CONSTRAINT "settings_singleton_check" CHECK ("settings"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "tracks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"bpm" double precision NOT NULL,
	"category" text NOT NULL,
	"beat_offset_ms" integer DEFAULT 0 NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"file_name" text NOT NULL,
	"origin" text NOT NULL,
	"source_url" text,
	"sha256" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tracks_origin_check" CHECK ("tracks"."origin" in ('catalog', 'upload')),
	CONSTRAINT "tracks_category_check" CHECK ("tracks"."category" in ('drum', 'arpeggio'))
);
--> statement-breakpoint
ALTER TABLE "matchups" ADD CONSTRAINT "matchups_left_track_id_tracks_id_fk" FOREIGN KEY ("left_track_id") REFERENCES "public"."tracks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matchups" ADD CONSTRAINT "matchups_right_track_id_tracks_id_fk" FOREIGN KEY ("right_track_id") REFERENCES "public"."tracks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "matchups_position_idx" ON "matchups" USING btree ("position");--> statement-breakpoint
CREATE INDEX "matchups_left_track_idx" ON "matchups" USING btree ("left_track_id");--> statement-breakpoint
CREATE INDEX "matchups_right_track_idx" ON "matchups" USING btree ("right_track_id");--> statement-breakpoint
CREATE INDEX "tracks_file_name_idx" ON "tracks" USING btree ("file_name");