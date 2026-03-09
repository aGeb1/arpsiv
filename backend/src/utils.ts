import { type PaperListItem, PaperListItemSchema } from "./types";

export function clampVote(vote: number): number {
  if (vote > 1) return 1;
  if (vote < -1) return -1;
  return vote;
}

export function parseJsonStringArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter((item) => item.length > 0);
    }
  } catch {
    // Fall through to comma-separated fallback.
  }

  return raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function normalizeUserId(userId?: string): string {
  const trimmed = userId?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : DEFAULT_USER_ID;
}

export function buildVectorLiteral(embedding: number[]): string {
  return `'[${embedding.join(",")}]'::vector`;
}

/**
 * Maps a database row to a PaperListItem object, parsing JSON strings and clamping votes.
 */
export function rowToPaperListItem(
  row: {
    id: string;
    title: string;
    authors: string;
    summary: string;
    published: string;
    arxivUrl: string;
    pdfUrl: string | null;
    categories: string;
    similarity: number | null;
    isSaved: boolean | null;
    isHidden: boolean | null;
    vote: number | null;
  },
  includeSimilarity: boolean,
): PaperListItem {
  return PaperListItemSchema.parse({
    id: row.id,
    title: row.title,
    authors: parseJsonStringArray(row.authors),
    summary: row.summary,
    published: row.published,
    arxivUrl: row.arxivUrl,
    pdfUrl: row.pdfUrl,
    categories: parseJsonStringArray(row.categories),
    similarity:
      includeSimilarity && row.similarity !== null ? row.similarity : null,
    action: {
      isSaved: row.isSaved ?? false,
      isHidden: row.isHidden ?? false,
      vote: clampVote(row.vote ?? 0),
    },
  });
}

// Moved from index.ts to break circular dependency
export const DEFAULT_USER_ID = "default";
export const DEFAULT_LIMIT = 25;
export const MAX_LIMIT = 100;
