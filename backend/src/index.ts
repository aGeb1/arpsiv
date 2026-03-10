import { cors } from "@elysiajs/cors";
import { Elysia } from "elysia";
import { papers as papersTable } from "./db/schema";
import { db } from "./db/utils";
import { actionRoutes } from "./routes/actions";
import { feedRoutes } from "./routes/feeds";
import { paperRoutes } from "./routes/papers";
import { CategoryStatSchema } from "./types";
import { parseJsonStringArray } from "./utils";

const app = new Elysia()
  .use(cors({ origin: true }))
  .get("/categories", async () => {
    const rows = await db
      .select({ categories: papersTable.categories })
      .from(papersTable)
      .limit(5000);

    const counts = new Map<string, number>();
    for (const row of rows) {
      for (const category of parseJsonStringArray(row.categories)) {
        counts.set(category, (counts.get(category) ?? 0) + 1);
      }
    }

    const categories = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 150)
      .map(([name, count]) => CategoryStatSchema.parse({ name, count }));

    return { categories };
  })
  .use(paperRoutes)
  .use(actionRoutes)
  .use(feedRoutes)
  .get("/health", () => ({ status: "ok" }));

app.listen(3000, () => {
  console.log("API running at http://localhost:3000");
});

export type App = typeof app;
export * from "./types";
