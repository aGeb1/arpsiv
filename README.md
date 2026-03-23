# arΨiv

The goal of arΨiv ( pronounced /ˈɑɹpˌsaɪv/ ) is to keep you ( or anyone else for that matter ) up to date on the latest research in a given field with a user experience comparable to [arxiv-sanity](https://github.com/karpathy/arxiv-sanity-lite) or [Scholar Inbox](https://scholar-inbox.com). A lot of features have already been implemented and it has the façade of something usable, but useful it is not ( yet ). It's also completely vibecoded, but I'm making efforts to refactor as I work so that it's not terrible.

Current capabilities:
- ingest papers from arXiv
- generate/store embeddings (pgvector + Ollama)
- search and filter papers
- save/hide/vote papers per user
- create and edit feed configs via YAML/config text in the frontend


## Quick start

```bash
bun install
docker compose up -d
bun run migrate
ollama pull qwen3-embedding:0.6b
bun run fetch
bun run dev
```

Frontend's at `http://localhost:5173`, backend's at `http://localhost:3000`. There's no documentation, just random AI-generated Markdown files.

## LICENSE

Copyright (c) 2026 Ari Gebhardt

Licensed under GNU Affero General Public License as stated in the [LICENSE](LICENSE):

```text
Copyright (c) 2026 Ari Gebhardt

This program is free software: you can redistribute it and/or modify it under
the terms of the GNU Affero General Public License as published by the Free
Software Foundation, either version 3 of the License, or (at your option) any
later version.

This program is distributed in the hope that it will be useful, but WITHOUT
ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS
FOR A PARTICULAR PURPOSE. See the GNU Affero General Public License for more
details.

You should have received a copy of the GNU Affero General Public License along
with this program. If not, see https://www.gnu.org/licenses/
```
