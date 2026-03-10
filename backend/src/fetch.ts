import { XMLParser } from "fast-xml-parser";
import { feedItems, feeds, papers as papersTable } from "./db/schema";
import { db, generateEmbedding, queryClientInstance } from "./db/utils";

const parser = new XMLParser({ ignoreAttributes: false });

const ARXIV_API_URL = "https://export.arxiv.org/api/query";
const DEFAULT_BATCH_SIZE = 200;
const DEFAULT_REQUEST_DELAY_MS = 3100;
const DEFAULT_MAX_RESULTS = 1000;
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_RETRY_DELAY_MS = 1200;

interface RawArxivAuthor {
  name?: string;
}

interface RawArxivCategory {
  "@_term"?: string;
}

interface RawArxivLink {
  "@_type"?: string;
  "@_href"?: string;
  "@_title"?: string;
}

interface RawArxivEntry {
  id?: string;
  title?: string;
  summary?: string;
  published?: string;
  updated?: string;
  author?: RawArxivAuthor | RawArxivAuthor[] | string | string[];
  link?: RawArxivLink | RawArxivLink[];
  category?: RawArxivCategory | RawArxivCategory[];
  "arxiv:primary_category"?: RawArxivCategory;
  "arxiv:comment"?: string;
  "arxiv:doi"?: string;
  "arxiv:journal_ref"?: string;
}

interface ArxivFeed {
  entry?: RawArxivEntry | RawArxivEntry[];
  "opensearch:totalResults"?: string | number;
}

interface ArxivResponse {
  feed?: ArxivFeed;
}

interface NormalizedArxivEntry {
  id: string;
  arxivUrl: string;
  title: string;
  authors: string[];
  summary: string;
  published: string;
  pdfUrl: string | null;
  categories: string[];
}

function asArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeWhitespace(text: string | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function parseArxivId(arxivUrl: string): string {
  const maybeId = arxivUrl.split("/").pop();
  if (!maybeId) {
    throw new Error(`Invalid arXiv URL: ${arxivUrl}`);
  }
  return maybeId;
}

function normalizeEntry(entry: RawArxivEntry): NormalizedArxivEntry | null {
  if (!entry.id || !entry.title || !entry.summary || !entry.published) {
    return null;
  }

  const authors = asArray(entry.author)
    .map((author) => {
      if (typeof author === "string") {
        return normalizeWhitespace(author);
      }
      return normalizeWhitespace(author.name);
    })
    .filter((author) => author.length > 0);

  const links = asArray(entry.link);
  const pdfUrl =
    links.find((link) => link["@_type"] === "application/pdf")?.["@_href"] ??
    links.find((link) => link["@_title"] === "pdf")?.["@_href"] ??
    null;

  const categoryTerms = asArray(entry.category)
    .map((category) => category["@_term"])
    .filter((term): term is string => Boolean(term))
    .map((term) => term.trim());

  const primaryCategory = entry["arxiv:primary_category"]?.["@_term"]?.trim();
  const categories = Array.from(
    new Set(
      [primaryCategory, ...categoryTerms].filter((term): term is string =>
        Boolean(term && term.length > 0),
      ),
    ),
  );

  return {
    id: parseArxivId(entry.id),
    arxivUrl: entry.id,
    title: normalizeWhitespace(entry.title),
    authors,
    summary: normalizeWhitespace(entry.summary),
    published: entry.published,
    pdfUrl,
    categories,
  };
}

async function fetchArxivPage(
  query: string,
  start: number,
  maxResults: number,
  retries = DEFAULT_MAX_RETRIES,
): Promise<{ entries: RawArxivEntry[]; totalResults: number }> {
  const params = new URLSearchParams({
    search_query: query,
    start: String(start),
    max_results: String(maxResults),
    sortBy: "submittedDate",
    sortOrder: "descending",
  });

  const userAgent = process.env.ARXIV_USER_AGENT ?? "arpsiv/0.1 (+local)";
  const url = `${ARXIV_API_URL}?${params.toString()}`;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": userAgent,
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} from arXiv API`);
      }

      const xml = await response.text();
      const parsed = parser.parse(xml) as ArxivResponse;
      const feed = parsed.feed;

      if (!feed) {
        return { entries: [], totalResults: 0 };
      }

      const entries = asArray(feed.entry);
      const totalResults = Number(feed["opensearch:totalResults"] ?? 0);

      return {
        entries,
        totalResults: Number.isFinite(totalResults) ? totalResults : 0,
      };
    } catch (error) {
      if (attempt === retries) {
        throw error;
      }

      const delayMs = DEFAULT_RETRY_DELAY_MS * attempt;
      console.warn(
        `arXiv request failed (attempt ${attempt}/${retries}). Retrying in ${delayMs}ms`,
      );
      await sleep(delayMs);
    }
  }

  return { entries: [], totalResults: 0 };
}

async function savePaper(entry: NormalizedArxivEntry, skipEmbeddings: boolean) {
  const embedding = skipEmbeddings
    ? []
    : await generateEmbedding(entry.summary);

  await db
    .insert(papersTable)
    .values({
      id: entry.id,
      title: entry.title,
      authors: JSON.stringify(entry.authors),
      summary: entry.summary,
      summaryEmbedding: embedding.length > 0 ? embedding : null,
      published: entry.published,
      arxivUrl: entry.arxivUrl,
      pdfUrl: entry.pdfUrl,
      categories: JSON.stringify(entry.categories),
    })
    .onConflictDoUpdate({
      target: papersTable.id,
      set: {
        title: entry.title,
        authors: JSON.stringify(entry.authors),
        summary: entry.summary,
        summaryEmbedding: embedding.length > 0 ? embedding : null,
        published: entry.published,
        arxivUrl: entry.arxivUrl,
        pdfUrl: entry.pdfUrl,
        categories: JSON.stringify(entry.categories),
      },
    });

  // Populate feed_items
  const allFeeds = await db.select().from(feeds);
  for (const feed of allFeeds) {
    let matches = true;

    if (feed.category && !entry.categories.includes(feed.category)) {
      matches = false;
    }

    if (matches && feed.query) {
      const q = feed.query.toLowerCase();
      const inTitle = entry.title.toLowerCase().includes(q);
      const inSummary = entry.summary.toLowerCase().includes(q);
      const inAuthors = entry.authors.some((a) => a.toLowerCase().includes(q));
      if (!inTitle && !inSummary && !inAuthors) {
        matches = false;
      }
    }

    if (matches) {
      await db
        .insert(feedItems)
        .values({
          feedId: feed.id,
          paperId: entry.id,
          status: "new",
        })
        .onConflictDoNothing();
    }
  }
}

async function ingestArxiv(query: string) {
  const maxResults = Number(
    process.env.ARXIV_MAX_RESULTS ?? DEFAULT_MAX_RESULTS,
  );
  const batchSize = Number(process.env.ARXIV_BATCH_SIZE ?? DEFAULT_BATCH_SIZE);
  const requestDelayMs = Number(
    process.env.ARXIV_REQUEST_DELAY_MS ?? DEFAULT_REQUEST_DELAY_MS,
  );
  const skipEmbeddings = process.env.ARXIV_SKIP_EMBEDDINGS === "1";

  let start = 0;
  let totalResults = Number.POSITIVE_INFINITY;
  let savedCount = 0;

  while (start < totalResults && start < maxResults) {
    const pageSize = Math.min(batchSize, maxResults - start);
    const { entries, totalResults: reportedTotal } = await fetchArxivPage(
      query,
      start,
      pageSize,
    );
    totalResults = reportedTotal;

    if (entries.length === 0) {
      break;
    }

    for (const rawEntry of entries) {
      const normalized = normalizeEntry(rawEntry);
      if (!normalized) {
        continue;
      }

      try {
        await savePaper(normalized, skipEmbeddings);
        savedCount += 1;
      } catch (error) {
        console.error(`Failed to upsert paper ${normalized.id}:`, error);
      }
    }

    start += entries.length;
    console.log(
      `Ingested ${savedCount} papers so far (${Math.min(start, totalResults)}/${Math.min(totalResults, maxResults)})`,
    );

    if (start < totalResults && start < maxResults) {
      await sleep(requestDelayMs);
    }
  }

  return { savedCount, totalResults };
}

const query = process.env.ARXIV_QUERY ?? "cat:cs.LG";
const { savedCount, totalResults } = await ingestArxiv(query);

console.log(
  `Finished ingest for "${query}". Upserted ${savedCount} papers (arXiv reports ${totalResults} total matches).`,
);

await queryClientInstance.end();
