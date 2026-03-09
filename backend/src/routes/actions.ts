import { and, eq } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { paperActions, papers as papersTable } from "../db/schema";
import { db } from "../db/utils";
import type { PaperActionState } from "../types";
import { clampVote, normalizeUserId } from "../utils";

/**
 * Asserts that a paper with the given ID exists in the database.
 * @throws Error if paper not found
 */
async function assertPaperExists(paperId: string): Promise<void> {
  const paper = await db
    .select({ id: papersTable.id })
    .from(papersTable)
    .where(eq(papersTable.id, paperId))
    .limit(1);

  if (paper.length === 0) {
    throw new Error("Paper not found");
  }
}

/**
 * Updates or creates a user's action state for a paper (saved, hidden, vote).
 */
async function upsertPaperAction(params: {
  userId: string;
  paperId: string;
  saved?: boolean;
  hidden?: boolean;
  vote?: number;
}): Promise<PaperActionState> {
  const userId = normalizeUserId(params.userId);

  const existing = await db
    .select({
      isSaved: paperActions.isSaved,
      isHidden: paperActions.isHidden,
      vote: paperActions.vote,
    })
    .from(paperActions)
    .where(
      and(
        eq(paperActions.userId, userId),
        eq(paperActions.paperId, params.paperId),
      ),
    )
    .limit(1);

  const current = existing[0];

  const nextAction: PaperActionState = {
    isSaved: params.saved ?? current?.isSaved ?? false,
    isHidden: params.hidden ?? current?.isHidden ?? false,
    vote: clampVote(params.vote ?? current?.vote ?? 0),
  };

  await db
    .insert(paperActions)
    .values({
      userId,
      paperId: params.paperId,
      isSaved: nextAction.isSaved,
      isHidden: nextAction.isHidden,
      vote: nextAction.vote,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [paperActions.userId, paperActions.paperId],
      set: {
        isSaved: nextAction.isSaved,
        isHidden: nextAction.isHidden,
        vote: nextAction.vote,
        updatedAt: new Date(),
      },
    });

  return nextAction;
}

export const actionRoutes = new Elysia()
  .post(
    "/papers/:id/action",
    async ({ params, body, set }) => {
      try {
        await assertPaperExists(params.id);

        if (
          body.saved === undefined &&
          body.hidden === undefined &&
          body.vote === undefined
        ) {
          set.status = 400;
          return {
            error: "At least one of 'saved', 'hidden', or 'vote' is required",
          };
        }

        const action = await upsertPaperAction({
          userId: body.userId ?? "",
          paperId: params.id,
          saved: body.saved,
          hidden: body.hidden,
          vote: body.vote,
        });

        return { action };
      } catch (error) {
        set.status = 404;
        return { error: String(error) };
      }
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        userId: t.Optional(t.String()),
        saved: t.Optional(t.Boolean()),
        hidden: t.Optional(t.Boolean()),
        vote: t.Optional(t.Number({ minimum: -1, maximum: 1 })),
      }),
    },
  )
  .post(
    "/papers/:id/save",
    async ({ params, body }) => {
      await assertPaperExists(params.id);
      const action = await upsertPaperAction({
        userId: body.userId ?? "",
        paperId: params.id,
        saved: body.saved,
      });
      return { action };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        userId: t.Optional(t.String()),
        saved: t.Boolean(),
      }),
    },
  )
  .post(
    "/papers/:id/hide",
    async ({ params, body }) => {
      await assertPaperExists(params.id);
      const action = await upsertPaperAction({
        userId: body.userId ?? "",
        paperId: params.id,
        hidden: body.hidden,
      });
      return { action };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        userId: t.Optional(t.String()),
        hidden: t.Boolean(),
      }),
    },
  )
  .post(
    "/papers/:id/vote",
    async ({ params, body }) => {
      await assertPaperExists(params.id);
      const action = await upsertPaperAction({
        userId: body.userId ?? "",
        paperId: params.id,
        vote: body.vote,
      });
      return { action };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        userId: t.Optional(t.String()),
        vote: t.Number({ minimum: -1, maximum: 1 }),
      }),
    },
  );
