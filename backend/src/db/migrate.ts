import { migrate } from "drizzle-orm/postgres-js/migrator";
import { db, queryClientInstance } from "./utils";

console.log("Confirming use of pgvector ...");
await queryClientInstance`CREATE EXTENSION IF NOT EXISTS vector`;

console.log("Running migrations ...");
await migrate(db, { migrationsFolder: "./drizzle" });

console.log("Closing database connection ...");
await queryClientInstance.end();
console.log("I AM DONE.");
