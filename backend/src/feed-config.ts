import { z } from "zod";

const NullableTrimmedString = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}, z.string().nullable().optional().transform((value) => value ?? null));

export const FeedConfigSchema = z.object({
  name: z
    .string()
    .transform((value) => value.trim())
    .refine((value) => value.length > 0, "name is required"),
  query: NullableTrimmedString,
  category: NullableTrimmedString,
});

export type FeedConfig = z.infer<typeof FeedConfigSchema>;

export function parseFeedConfigYaml(yaml: string): FeedConfig {
  let parsed: unknown;
  try {
    parsed = Bun.YAML.parse(yaml);
  } catch (error) {
    throw new Error(`Invalid YAML: ${error instanceof Error ? error.message : String(error)}`);
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Invalid YAML: expected a mapping/object at root");
  }

  return FeedConfigSchema.parse(parsed);
}

export function serializeFeedConfigYaml(config: FeedConfig): string {
  const normalized = FeedConfigSchema.parse(config);
  return Bun.YAML.stringify(normalized);
}

export function feedConfigFromFeedAttributes(attrs: {
  name: string;
  query: string | null;
  category: string | null;
}): FeedConfig {
  return FeedConfigSchema.parse(attrs);
}
