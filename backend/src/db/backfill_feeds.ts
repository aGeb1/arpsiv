import { parseJsonStringArray } from "../utils";
import { feedItems, feeds, papers as papersTable } from "./schema";
import { db, queryClientInstance } from "./utils";

async function backfill() {
  console.log("Fetching all feeds...");
  const allFeeds = await db.select().from(feeds);
  console.log(`Found ${allFeeds.length} feeds.`);

  console.log("Fetching all papers...");
  const allPapers = await db.select().from(papersTable);
  console.log(`Found ${allPapers.length} papers.`);

  let matchCount = 0;

  for (const feed of allFeeds) {
    console.log(`Processing feed: "${feed.name}" (ID: ${feed.id})`);

    // Split query into keywords
    const keywords = feed.query
      ? feed.query
          .toLowerCase()
          .split(/[\s,]+/)
          .filter((k) => k.length > 0)
      : [];

    for (const paper of allPapers) {
      let matches = true;
      const paperCategories = parseJsonStringArray(paper.categories);
      const paperAuthors = parseJsonStringArray(paper.authors);

      if (feed.category && !paperCategories.includes(feed.category)) {
        matches = false;
      }

      if (matches && keywords.length > 0) {
        const titleLower = paper.title.toLowerCase();
        const summaryLower = paper.summary.toLowerCase();
        const authorsLower = paperAuthors.map((a) => a.toLowerCase());

        // OR logic: any keyword matches
        const anyKeywordMatches = keywords.some(
          (k) =>
            titleLower.includes(k) ||
            summaryLower.includes(k) ||
            authorsLower.some((a) => a.includes(k)),
        );

        if (!anyKeywordMatches) {
          matches = false;
        }
      }

      if (matches) {
        await db
          .insert(feedItems)
          .values({
            feedId: feed.id,
            paperId: paper.id,
            status: "new",
          })
          .onConflictDoNothing();
        matchCount++;
      }
    }
  }

  console.log(
    `Backfill complete. Populated ${matchCount} items across all feeds.`,
  );
}

await backfill().catch(console.error);
await queryClientInstance.end();
