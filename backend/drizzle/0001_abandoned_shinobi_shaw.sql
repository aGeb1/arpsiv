ALTER TABLE "feeds" ADD COLUMN "config_yaml" text;

UPDATE "feeds"
SET "config_yaml" = concat(
  'name: ', to_json("name")::text, E'\n',
  'query: ', COALESCE(to_json("query")::text, 'null'), E'\n',
  'category: ', COALESCE(to_json("category")::text, 'null'), E'\n'
)
WHERE "config_yaml" IS NULL;