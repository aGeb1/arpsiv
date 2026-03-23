CREATE TABLE "feed_paper_status" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "feed_paper_status_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" text NOT NULL,
	"feed_id" text NOT NULL,
	"paper_id" text NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "feed_paper_status_user_feed_paper_unique" UNIQUE("user_id","feed_id","paper_id")
);
--> statement-breakpoint
ALTER TABLE "feed_paper_status" ADD CONSTRAINT "feed_paper_status_feed_id_feeds_id_fk" FOREIGN KEY ("feed_id") REFERENCES "public"."feeds"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "feed_paper_status" ADD CONSTRAINT "feed_paper_status_paper_id_papers_id_fk" FOREIGN KEY ("paper_id") REFERENCES "public"."papers"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
INSERT INTO "feed_paper_status" ("user_id", "feed_id", "paper_id", "status", "created_at", "updated_at")
SELECT f."user_id", fi."feed_id", fi."paper_id", fi."status", fi."created_at", fi."updated_at"
FROM "feed_items" fi
JOIN "feeds" f ON f."id" = fi."feed_id"
ON CONFLICT ("user_id", "feed_id", "paper_id") DO NOTHING;
--> statement-breakpoint
DROP TABLE "feed_items";