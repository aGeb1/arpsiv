import { z } from "zod";

export const PaperActionStateSchema = z.object({
  isSaved: z.boolean(),
  isHidden: z.boolean(),
  vote: z.number().int().min(-1).max(1),
});

export const PaperSchema = z.object({
  id: z.string(),
  title: z.string(),
  authors: z.array(z.string()),
  summary: z.string(),
  published: z.string(),
  arxivUrl: z.string(),
  pdfUrl: z.string().nullable(),
  categories: z.array(z.string()),
});

export const PaperListItemSchema = PaperSchema.extend({
  similarity: z.number().nullable(),
  action: PaperActionStateSchema,
});

export const CategoryStatSchema = z.object({
  name: z.string(),
  count: z.number().int().nonnegative(),
});

export const FeedSchema = z.object({
  id: z.string(),
  name: z.string(),
  query: z.string().nullable(),
  category: z.string().nullable(),
  configYaml: z.string().optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const FeedPaperStatusSchema = z.object({
  id: z.number().int(),
  userId: z.string(),
  feedId: z.string(),
  paperId: z.string(),
  status: z.enum(["new", "seen", "dismissed"]),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const PaperDetailSchema = PaperListItemSchema.extend({
  related: z.array(PaperListItemSchema),
});

export type PaperActionState = z.infer<typeof PaperActionStateSchema>;
export type Paper = z.infer<typeof PaperSchema>;
export type PaperListItem = z.infer<typeof PaperListItemSchema>;
export type PaperDetail = z.infer<typeof PaperDetailSchema>;
export type CategoryStat = z.infer<typeof CategoryStatSchema>;
export type QueryResult = PaperListItem;
export type Feed = z.infer<typeof FeedSchema>;
export type FeedPaperStatus = z.infer<typeof FeedPaperStatusSchema>;
