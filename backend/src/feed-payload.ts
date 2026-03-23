import {
  type FeedConfig,
  FeedConfigSchema,
  parseFeedConfigYaml,
} from "./feed-config";

type FeedConfigInput = {
  name?: string;
  query?: string | null;
  category?: string | null;
  configYaml?: string;
};

export function resolveFeedConfigInput(input: FeedConfigInput): FeedConfig {
  const yaml = input.configYaml?.trim();
  if (yaml && yaml.length > 0) {
    return parseFeedConfigYaml(yaml);
  }

  return FeedConfigSchema.parse({
    name: input.name,
    query: input.query ?? null,
    category: input.category ?? null,
  });
}
