import type { FeedConfig } from "./feed-config";
import { parseJsonStringArray } from "./utils";

type PaperLike = {
  title: string;
  summary: string;
  authors: string | string[];
  categories: string | string[];
};

function normalizeStringArray(value: string | string[]): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => item.trim()).filter((item) => item.length > 0);
  }
  return parseJsonStringArray(value);
}

export function paperMatchesFeedConfig(
  paper: PaperLike,
  config: Pick<FeedConfig, "query" | "category">,
): boolean {
  const categories = normalizeStringArray(paper.categories);
  if (config.category && !categories.includes(config.category)) {
    return false;
  }

  if (config.query) {
    const q = config.query.toLowerCase();
    const title = paper.title.toLowerCase();
    const summary = paper.summary.toLowerCase();
    const authors = normalizeStringArray(paper.authors).map((a) =>
      a.toLowerCase(),
    );

    if (
      !title.includes(q) &&
      !summary.includes(q) &&
      !authors.some((author) => author.includes(q))
    ) {
      return false;
    }
  }

  return true;
}
