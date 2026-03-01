// Managing fetching data for databases, currently only arXiv.

import { XMLParser } from "fast-xml-parser";
import { z } from "zod";
import { papers as papersTable } from "./db/schema";
import { db, generateEmbedding, queryClientInstance } from "./db/utils";

const parser = new XMLParser({ ignoreAttributes: false });

const ArxivEntrySchema = z.object({
	id: z.string(),
	"arxiv:primary_category": z.object({ "@_term": z.string() }),
});

interface ArxivEntry {
	id: string;
	title: string;
	author: string | string[];
	summary: string;
	published: string;
	link?: Array<{ "@_type": string; "@_href": string }>;
	"arxiv:primary_category"?: { "@_term": string };
}

async function fetchArxiv(query: string, start = 0, max = 10) {
	const url = `https://export.arxiv.org/api/query?search_query=${query}&start=${start}&max_results=${max}`;

	const res = await fetch(url);
	const data = parser.parse(await res.text());
	const entries = Array.isArray(data.feed.entry)
		? data.feed.entry
		: [data.feed.entry];

	return entries;
}

async function savePapers(entries: ArxivEntry[]) {
	for (const entry of entries) {
		const validatedEntry = ArxivEntrySchema.parse(entry);

		try {
			const embedding = await generateEmbedding(entry.summary);

			await db
				.insert(papersTable)
				.values({
					id:
						entry.id.split("/").pop() ||
						(() => {
							throw new Error(`Invalid ID format: ${entry.id}`);
						})(),
					title: entry.title,
					authors: JSON.stringify(
						Array.isArray(entry.author) ? entry.author : [entry.author],
					),
					summary: entry.summary,
					summaryEmbedding: embedding.length > 0 ? embedding : null,
					published: entry.published,
					arxivUrl: entry.id,
					pdfUrl: entry.link?.find((l) => l["@_type"] === "application/pdf")?.[
						"@_href"
					],
					categories: validatedEntry["arxiv:primary_category"]?.["@_term"],
				})
				.onConflictDoNothing();
		} catch (error) {
			console.error(`Failed to insert paper ${entry.id}:`, error);
		}
	}
}

// For sake of simplicity, only fetches ten papers from cs.LG.
const papers = await fetchArxiv("cat:cs.LG");
await savePapers(papers);
console.log(`Saved ${papers.length} papers to database`);

await queryClientInstance.end();
