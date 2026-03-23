import { queryClientInstance } from "./utils";

console.log(
  "backfill_feeds.ts is obsolete: feed membership is now computed dynamically from papers.",
);

await queryClientInstance.end();
