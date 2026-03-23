type FeedFields = {
  name: string;
  query: string | null;
  category: string | null;
};

function needsQuotes(value: string): boolean {
  return /[:#\n\r]|^\s|\s$/.test(value);
}

function formatScalar(value: string | null): string {
  if (value === null) return "null";
  if (value.length === 0) return '""';
  return needsQuotes(value) ? JSON.stringify(value) : value;
}

export function buildFeedConfigText(fields: FeedFields): string {
  return [
    `name: ${formatScalar(fields.name)}`,
    `query: ${formatScalar(fields.query)}`,
    `category: ${formatScalar(fields.category)}`,
  ].join("\n");
}

export const defaultNewFeedConfigText = buildFeedConfigText({
  name: "New Feed",
  query: null,
  category: null,
});
