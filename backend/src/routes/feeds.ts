import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { feedPaperStatus, feeds, paperActions, papers as papersTable } from "../db/schema";
import { db } from "../db/utils";
import { type FeedConfig, serializeFeedConfigYaml } from "../feed-config";
import { paperMatchesFeedConfig } from "../feed-matching";
import { resolveFeedConfigInput } from "../feed-payload";
import {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  normalizeUserId,
  rowToPaperListItem,
} from "../utils";

export const feedRoutes = new Elysia()
  .get(
    "/feeds",
    async ({ query }) => {
      const userId = normalizeUserId(query.userId);
      const results = await db
        .select()
        .from(feeds)
        .where(eq(feeds.userId, userId))
        .orderBy(desc(feeds.createdAt));

      return {
        feeds: results.map((feed) => ({
          ...feed,
          configYaml:
            feed.configYaml ??
            serializeFeedConfigYaml({
              name: feed.name,
              query: feed.query,
              category: feed.category,
            }),
        })),
      };
    },
    {
      query: t.Object({
        userId: t.Optional(t.String()),
      }),
    },
  )
  .post(
    "/feeds",
    async ({ body, set }) => {
      const userId = normalizeUserId(body.userId);
      const id = crypto.randomUUID();

      let config: FeedConfig;
      try {
        config = resolveFeedConfigInput({
          name: body.name,
          query: body.query,
          category: body.category,
          configYaml: body.configYaml,
        });
      } catch (error) {
        set.status = 400;
        return {
          error:
            error instanceof Error ? error.message : "Invalid feed config",
        };
      }

      const configYaml = serializeFeedConfigYaml(config);

      const [newFeed] = await db
        .insert(feeds)
        .values({
          id,
          userId,
          name: config.name,
          query: config.query,
          category: config.category,
          configYaml,
        })
        .returning();

      const allPapers = await db.select().from(papersTable);
      const matchedCount = allPapers.filter((paper) =>
        paperMatchesFeedConfig(paper, config),
      ).length;

      return {
        feed: {
          ...newFeed,
          configYaml,
        },
        matchedCount,
      };
    },
    {
      body: t.Object({
        userId: t.Optional(t.String()),
        name: t.Optional(t.String()),
        query: t.Optional(t.Nullable(t.String())),
        category: t.Optional(t.Nullable(t.String())),
        configYaml: t.Optional(t.String()),
      }),
    },
  )
  .put(
    "/feeds/:id",
    async ({ params, body, query, set }) => {
      const userId = normalizeUserId(query.userId);

      const [existingFeed] = await db
        .select()
        .from(feeds)
        .where(and(eq(feeds.id, params.id), eq(feeds.userId, userId)))
        .limit(1);

      if (!existingFeed) {
        set.status = 404;
        return { error: "Feed not found" };
      }

      let config: FeedConfig;
      try {
        config = resolveFeedConfigInput({
          name: body.name,
          query: body.query,
          category: body.category,
          configYaml: body.configYaml,
        });
      } catch (error) {
        set.status = 400;
        return {
          error:
            error instanceof Error ? error.message : "Invalid feed config",
        };
      }

      const configYaml = serializeFeedConfigYaml(config);

      const [updatedFeed] = await db
        .update(feeds)
        .set({
          name: config.name,
          query: config.query,
          category: config.category,
          configYaml,
          updatedAt: new Date(),
        })
        .where(and(eq(feeds.id, params.id), eq(feeds.userId, userId)))
        .returning();

      const allPapers = await db.select().from(papersTable);
      const matchedCount = allPapers.filter((paper) =>
        paperMatchesFeedConfig(paper, config),
      ).length;

      return {
        feed: {
          ...updatedFeed,
          configYaml,
        },
        matchedCount,
      };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      query: t.Object({
        userId: t.Optional(t.String()),
      }),
      body: t.Object({
        name: t.Optional(t.String()),
        query: t.Optional(t.Nullable(t.String())),
        category: t.Optional(t.Nullable(t.String())),
        configYaml: t.Optional(t.String()),
      }),
    },
  )
  .delete(
    "/feeds/:id",
    async ({ params, query }) => {
      const userId = normalizeUserId(query.userId);
      await db
        .delete(feeds)
        .where(and(eq(feeds.id, params.id), eq(feeds.userId, userId)));
      return { success: true };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      query: t.Object({
        userId: t.Optional(t.String()),
      }),
    },
  )
  .get(
    "/feeds/:id/papers",
    async ({ params, query, set }) => {
      const userId = normalizeUserId(query.userId);
      const status = query.status ?? "new";
      const limit = Math.min(
        Math.max(query.limit ?? DEFAULT_LIMIT, 1),
        MAX_LIMIT,
      );
      const offset = Math.max(query.offset ?? 0, 0);

      const [feed] = await db
        .select()
        .from(feeds)
        .where(and(eq(feeds.id, params.id), eq(feeds.userId, userId)))
        .limit(1);

      if (!feed) {
        set.status = 404;
        return { error: "Feed not found" };
      }

      const conditions = [];

      if (feed.category) {
        conditions.push(sql`${papersTable.categories} LIKE ${`%"${feed.category}"%`}`);
      }

      if (feed.query) {
        const q = `%${feed.query}%`;
        conditions.push(
          or(
            ilike(papersTable.title, q),
            ilike(papersTable.summary, q),
            ilike(papersTable.authors, q),
          ),
        );
      }

      if (status === "new") {
        conditions.push(
          or(eq(feedPaperStatus.status, "new"), sql`${feedPaperStatus.status} IS NULL`),
        );
      } else {
        conditions.push(eq(feedPaperStatus.status, status));
      }

      const rows = await db
        .select({
          id: papersTable.id,
          title: papersTable.title,
          authors: papersTable.authors,
          summary: papersTable.summary,
          published: papersTable.published,
          arxivUrl: papersTable.arxivUrl,
          pdfUrl: papersTable.pdfUrl,
          categories: papersTable.categories,
          similarity: sql<number | null>`NULL`,
          isSaved: paperActions.isSaved,
          isHidden: paperActions.isHidden,
          vote: paperActions.vote,
        })
        .from(papersTable)
        .leftJoin(
          paperActions,
          and(
            eq(paperActions.paperId, papersTable.id),
            eq(paperActions.userId, userId),
          ),
        )
        .leftJoin(
          feedPaperStatus,
          and(
            eq(feedPaperStatus.feedId, params.id),
            eq(feedPaperStatus.paperId, papersTable.id),
            eq(feedPaperStatus.userId, userId),
          ),
        )
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(papersTable.published), desc(papersTable.createdAt))
        .limit(limit + 1)
        .offset(offset);

      const hasMore = rows.length > limit;
      const slicedRows = hasMore ? rows.slice(0, limit) : rows;

      return {
        results: slicedRows.map((row) => rowToPaperListItem(row, false)),
        hasMore,
        nextOffset: offset + slicedRows.length,
      };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      query: t.Object({
        userId: t.Optional(t.String()),
        status: t.Optional(
          t.Union([
            t.Literal("new"),
            t.Literal("seen"),
            t.Literal("dismissed"),
          ]),
        ),
        limit: t.Optional(t.Number()),
        offset: t.Optional(t.Number()),
      }),
    },
  )
  .post(
    "/feeds/:id/papers/:paperId/status",
    async ({ params, body, query, set }) => {
      const userId = normalizeUserId(query.userId);

      const [feed] = await db
        .select()
        .from(feeds)
        .where(and(eq(feeds.id, params.id), eq(feeds.userId, userId)))
        .limit(1);

      if (!feed) {
        set.status = 404;
        return { error: "Feed not found" };
      }

      await db
        .insert(feedPaperStatus)
        .values({
          userId,
          feedId: params.id,
          paperId: params.paperId,
          status: body.status,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [
            feedPaperStatus.userId,
            feedPaperStatus.feedId,
            feedPaperStatus.paperId,
          ],
          set: {
            status: body.status,
            updatedAt: new Date(),
          },
        });

      return { success: true };
    },
    {
      params: t.Object({
        id: t.String(),
        paperId: t.String(),
      }),
      body: t.Object({
        status: t.Union([
          t.Literal("new"),
          t.Literal("seen"),
          t.Literal("dismissed"),
        ]),
      }),
      query: t.Object({
        userId: t.Optional(t.String()),
      }),
    },
  );
