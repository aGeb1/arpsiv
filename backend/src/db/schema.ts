import {
  boolean,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  vector,
} from "drizzle-orm/pg-core";

export const papers = pgTable("papers", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  authors: text("authors").notNull(), // JSON array stored as string
  summary: text("summary").notNull(),
  summaryEmbedding: vector("summary_embedding", { dimensions: 1024 }),
  published: text("published").notNull(),
  arxivUrl: text("arxiv_url").notNull().unique(),
  pdfUrl: text("pdf_url"),
  categories: text("categories").notNull(), // JSON array stored as string
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const paperActions = pgTable(
  "paper_actions",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    userId: text("user_id").notNull(),
    paperId: text("paper_id")
      .notNull()
      .references(() => papers.id, { onDelete: "cascade" }),
    isSaved: boolean("is_saved").notNull().default(false),
    isHidden: boolean("is_hidden").notNull().default(false),
    vote: integer("vote").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    unique("paper_actions_user_paper_unique").on(table.userId, table.paperId),
  ],
);

export const feeds = pgTable("feeds", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  query: text("query"),
  category: text("category"),
  configYaml: text("config_yaml"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const feedPaperStatus = pgTable(
  "feed_paper_status",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    userId: text("user_id").notNull(),
    feedId: text("feed_id")
      .notNull()
      .references(() => feeds.id, { onDelete: "cascade" }),
    paperId: text("paper_id")
      .notNull()
      .references(() => papers.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("new"), // 'new', 'seen', 'dismissed'
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    unique("feed_paper_status_user_feed_paper_unique").on(
      table.userId,
      table.feedId,
      table.paperId,
    ),
  ],
);
