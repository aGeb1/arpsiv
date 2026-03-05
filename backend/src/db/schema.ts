import { pgTable, text, timestamp, vector } from "drizzle-orm/pg-core";

export const papers = pgTable("papers", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  authors: text("authors").notNull(), // JSON array stored as string
  summary: text("summary").notNull(),
  summaryEmbedding: vector("summary_embedding", { dimensions: 1024 }),
  published: text("published").notNull(),
  arxivUrl: text("arxiv_url").notNull().unique(),
  pdfUrl: text("pdf_url"),
  categories: text("categories").notNull(), // Comma-separated or JSON
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
