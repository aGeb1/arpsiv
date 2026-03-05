import { drizzle } from "drizzle-orm/postgres-js";
import { Ollama } from "ollama";
import postgres from "postgres";

const queryClient = postgres({
  host: "localhost",
  port: 5432,
  database: "my_database",
  username: "user",
  password: "password",
});

export const db = drizzle(queryClient);
export const queryClientInstance = queryClient;
export const ollama = new Ollama({ host: "http://localhost:11434" });

export async function generateEmbedding(text: string): Promise<number[]> {
  try {
    const response = await ollama.embed({
      model: "qwen3-embedding:0.6b",
      input: text,
    });

    const responseEmbedding = response.embeddings?.[0];
    if (!responseEmbedding || !Array.isArray(responseEmbedding)) {
      throw new Error("Failed to generate embedding: No embeddings returned");
    }

    return responseEmbedding;
  } catch (error) {
    console.error("Error generating embedding:", error);
    return [];
  }
}
