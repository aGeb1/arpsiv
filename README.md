# arψiv

The goal of arψiv ( pronounced /ˈɑɹpˌsaɪv/ ) is to keep you ( or anyone else for that matter ) up to date on the latest research in a given field with a user experience comparable to [arxiv-sanity](https://github.com/karpathy/arxiv-sanity-lite) or [Scholar Inbox](https://scholar-inbox.com). In the future it will have neat features like complex semantic filters and RSS feeds with the most pertinent research. Right now it just sends an API request to arXiv and puts paper metadata in a Postgres instance, and that's pretty cool too.

## Install

To set up the project, install the Bun dependencies:

```bash
bun install
```

then spin up a Postgres container:

```bash
docker compose up -d
```

then generate the Drizzle ORM schemas ( although this might have been done for you ):

```bash
bun run drizzle-kit generate
```

then migrate:

```bash
bun run migrate
```

Before populating the database you need the AI model that creates vector embeddings for the papers, which runs through Ollama. The docs are [here](https://docs.ollama.com/) but once it's running you're going to want to get the specific model used for this project:

```bash
ollama pull qwen3-embedding:0.6b
```

then "populate" the database with the latest arXiv papers ( although right now it only gets the last ten papers, so not quite populating ):

```bash
bun run fetch
```

and then run the server:

```bash
bun run index.ts
```

I'm probably missing something but this should be enough information so you can fill in the blanks yourself.

## To do

This is less of a roadmap and more of a list of the most minimal elements of code maintenance that I just didn't feel like doing:
- [ ] Continuous testing
- [ ] _Any_ testing
- [ ] Well thought out type validation
- [ ] Documentation
  - [ ] Automated API documentation
- [ ] Proper error handling

There are also some other features that I plan on adding very soon:
- [ ] Frontend
- [ ] A script to properly populate the database
  - [ ] Equivalent scripts for other preprint repositories
- [ ] Customizable research feeds
  - [ ] Integrations for RSS and mailing lists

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
