import { and, desc, eq, notInArray, sql } from "drizzle-orm";
import { Elysia, t } from "elysia";
import {
  feedItems,
  feeds,
  paperActions,
  papers as papersTable,
} from "../db/schema";
import { db } from "../db/utils";
import { resolveFeedConfigInput } from "../feed-payload";
import { type FeedConfig, serializeFeedConfigYaml } from "../feed-config";
import { paperMatchesFeedConfig } from "../feed-matching";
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

      // Backfill existing papers into the new feed
      const allPapers = await db.select().from(papersTable);
      const feedItemsToInsert = [];

      for (const paper of allPapers) {
        if (paperMatchesFeedConfig(paper, config)) {
          feedItemsToInsert.push({
            feedId: id,
            paperId: paper.id,
            status: "new",
          });
        }
      }

      if (feedItemsToInsert.length > 0) {
        // Insert in batches if there are many matches
        await db
          .insert(feedItems)
          .values(feedItemsToInsert)
          .onConflictDoNothing();
      }

      return {
        feed: {
          ...newFeed,
          configYaml,
        },
        matchedCount: feedItemsToInsert.length,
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
      const matchingPaperIds = allPapers
        .filter((paper) => paperMatchesFeedConfig(paper, config))
        .map((paper) => paper.id);

      if (matchingPaperIds.length > 0) {
        await db
          .delete(feedItems)
          .where(
            and(
              eq(feedItems.feedId, params.id),
              notInArray(feedItems.paperId, matchingPaperIds),
            ),
          );
      } else {
        await db.delete(feedItems).where(eq(feedItems.feedId, params.id));
      }

      const feedItemsToInsert = matchingPaperIds.map((paperId) => ({
        feedId: params.id,
        paperId,
        status: "new" as const,
      }));

      if (feedItemsToInsert.length > 0) {
        await db
          .insert(feedItems)
          .values(feedItemsToInsert)
          .onConflictDoNothing();
      }

      return {
        feed: {
          ...updatedFeed,
          configYaml,
        },
        matchedCount: matchingPaperIds.length,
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
    async ({ params, query }) => {
      const userId = normalizeUserId(query.userId);
      const status = query.status ?? "new";
      const limit = Math.min(
        Math.max(query.limit ?? DEFAULT_LIMIT, 1),
        MAX_LIMIT,
      );
      const offset = Math.max(query.offset ?? 0, 0);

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
          feedItemId: feedItems.id,
          feedStatus: feedItems.status,
        })
        .from(feedItems)
        .innerJoin(papersTable, eq(feedItems.paperId, papersTable.id))
        .leftJoin(
          paperActions,
          and(
            eq(paperActions.paperId, papersTable.id),
            eq(paperActions.userId, userId),
          ),
        )
        .innerJoin(feeds, eq(feedItems.feedId, feeds.id))
        .where(
          and(
            eq(feeds.id, params.id),
            eq(feeds.userId, userId),
            eq(feedItems.status, status),
          ),
        )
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
    async ({ params, body, query }) => {
      const userId = normalizeUserId(query.userId);

      // Ensure the feed belongs to the user
      const [feed] = await db
        .select()
        .from(feeds)
        .where(and(eq(feeds.id, params.id), eq(feeds.userId, userId)))
        .limit(1);

      if (!feed) {
        throw new Error("Feed not found");
      }

      await db
        .update(feedItems)
        .set({ status: body.status, updatedAt: new Date() })
        .where(
          and(
            eq(feedItems.feedId, params.id),
            eq(feedItems.paperId, params.paperId),
          ),
        );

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
