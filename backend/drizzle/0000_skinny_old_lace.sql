CREATE TABLE "papers" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"authors" text NOT NULL,
	"summary" text NOT NULL,
	"summary_embedding" vector(1024),
	"published" text NOT NULL,
	"arxiv_url" text NOT NULL,
	"pdf_url" text,
	"categories" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "papers_arxiv_url_unique" UNIQUE("arxiv_url")
);
