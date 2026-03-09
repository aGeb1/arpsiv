import type {
  App as AppType,
  CategoryStat,
  PaperDetail,
  PaperListItem,
} from "@arpsiv/backend";
import { treaty } from "@elysiajs/eden";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import "./App.css";

const app = treaty<AppType>("localhost:3000");
const USER_ID = "default";

function formatDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(parsed);
}

const App = () => {
  const [query, setQuery] = createSignal("");
  const [sort, setSort] = createSignal<"latest" | "relevant">("latest");
  const [selectedCategory, setSelectedCategory] = createSignal("");
  const [savedOnly, setSavedOnly] = createSignal(false);
  const [includeHidden, setIncludeHidden] = createSignal(false);

  const [papers, setPapers] = createSignal<PaperListItem[]>([]);
  const [selectedPaperId, setSelectedPaperId] = createSignal<string | null>(
    null,
  );
  const [selectedPaper, setSelectedPaper] = createSignal<PaperDetail | null>(
    null,
  );
  const [categories, setCategories] = createSignal<CategoryStat[]>([]);

  const [isLoadingPapers, setIsLoadingPapers] = createSignal(false);
  const [isLoadingDetail, setIsLoadingDetail] = createSignal(false);
  const [busyAction, setBusyAction] = createSignal<string | null>(null);
  const [error, setError] = createSignal<string | null>(null);

  const activePaper = createMemo(() => selectedPaper());

  const fetchCategories = async () => {
    const { data, error: apiError } = await app.categories.get();
    if (apiError) {
      setError("Failed to load categories.");
      return;
    }
    setCategories(data.categories);
  };

  const fetchPapers = async () => {
    setIsLoadingPapers(true);
    setError(null);

    const { data, error: apiError } = await app.papers.get({
      query: {
        q: query().trim() || undefined,
        category: selectedCategory() || undefined,
        sort: sort(),
        limit: 30,
        offset: 0,
        savedOnly: savedOnly(),
        includeHidden: includeHidden(),
        userId: USER_ID,
      },
    });

    setIsLoadingPapers(false);

    if (apiError) {
      setError("Failed to load papers.");
      setPapers([]);
      setSelectedPaperId(null);
      setSelectedPaper(null);
      return;
    }

    setPapers(data.results);

    const currentSelection = selectedPaperId();
    const stillExists = currentSelection
      ? data.results.some((paper) => paper.id === currentSelection)
      : false;

    if (!stillExists) {
      const nextPaper = data.results[0];
      setSelectedPaperId(nextPaper ? nextPaper.id : null);
    }
  };

  const fetchPaperDetail = async (paperId: string) => {
    setIsLoadingDetail(true);
    const { data, error: apiError } = await app.papers({ id: paperId }).get({
      query: { userId: USER_ID },
    });
    setIsLoadingDetail(false);

    if (apiError || !data.paper) {
      setError("Failed to load paper detail.");
      return;
    }

    setSelectedPaper(data.paper);
  };

  const runAction = async (
    paperId: string,
    action: { saved?: boolean; hidden?: boolean; vote?: number },
  ) => {
    setBusyAction(paperId);
    const { error: apiError } = await app.papers({ id: paperId }).action.post({
      userId: USER_ID,
      ...action,
    });
    setBusyAction(null);

    if (apiError) {
      setError("Failed to update paper action.");
      return;
    }

    await fetchPapers();
    if (selectedPaperId() === paperId) {
      await fetchPaperDetail(paperId);
    }
  };

  createEffect(() => {
    void fetchPapers();
  });

  createEffect(() => {
    const paperId = selectedPaperId();
    if (paperId) {
      void fetchPaperDetail(paperId);
    } else {
      setSelectedPaper(null);
    }
  });

  void fetchCategories();

  return (
    <main class="app-shell">
      <header class="top-bar">
        <h1>arψiv Inbox</h1>
        <p>Baseline feed + triage UI</p>
      </header>

      <section class="workspace">
        <aside class="left-panel">
          <div class="controls">
            <input
              type="search"
              value={query()}
              onInput={(event) => setQuery(event.currentTarget.value)}
              placeholder="Search by topic, method, or author"
            />
            <div class="row">
              <select
                value={sort()}
                onChange={(event) =>
                  setSort(event.currentTarget.value as "latest" | "relevant")
                }
              >
                <option value="latest">Latest</option>
                <option value="relevant">Relevant</option>
              </select>
              <select
                value={selectedCategory()}
                onChange={(event) =>
                  setSelectedCategory(event.currentTarget.value)
                }
              >
                <option value="">All categories</option>
                <For each={categories()}>
                  {(category) => (
                    <option value={category.name}>
                      {category.name} ({category.count})
                    </option>
                  )}
                </For>
              </select>
            </div>
            <div class="row toggles">
              <label>
                <input
                  type="checkbox"
                  checked={savedOnly()}
                  onChange={(event) =>
                    setSavedOnly(event.currentTarget.checked)
                  }
                />
                Saved only
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={includeHidden()}
                  onChange={(event) =>
                    setIncludeHidden(event.currentTarget.checked)
                  }
                />
                Show hidden
              </label>
            </div>
            <button type="button" onClick={() => void fetchPapers()}>
              Refresh feed
            </button>
          </div>

          <div class="paper-list">
            <Show when={!isLoadingPapers()} fallback={<p>Loading papers...</p>}>
              <Show
                when={papers().length > 0}
                fallback={<p>No papers found for current filters.</p>}
              >
                <For each={papers()}>
                  {(paper) => (
                    <button
                      type="button"
                      class={`paper-card ${selectedPaperId() === paper.id ? "active" : ""}`}
                      onClick={() => setSelectedPaperId(paper.id)}
                    >
                      <strong>{paper.title}</strong>
                      <span>{paper.authors.slice(0, 3).join(", ")}</span>
                      <span>
                        {formatDate(paper.published)}{" "}
                        {paper.similarity !== null
                          ? `· ${(paper.similarity * 100).toFixed(1)}%`
                          : ""}
                      </span>
                      <span class="meta">
                        {paper.action.isSaved ? "Saved" : ""}
                        {paper.action.isHidden ? " Hidden" : ""}
                        {paper.action.vote !== 0
                          ? ` Vote ${paper.action.vote > 0 ? "+1" : "-1"}`
                          : ""}
                      </span>
                    </button>
                  )}
                </For>
              </Show>
            </Show>
          </div>
        </aside>

        <section class="detail-panel">
          <Show when={error()}>
            {(message) => <p class="error">{message()}</p>}
          </Show>

          <Show
            when={!isLoadingDetail()}
            fallback={<p>Loading paper detail...</p>}
          >
            <Show
              when={activePaper()}
              fallback={<p>Select a paper to view details.</p>}
            >
              {(paper) => (
                <article>
                  <h2>{paper().title}</h2>
                  <p class="authors">{paper().authors.join(", ")}</p>
                  <p class="date">Published {formatDate(paper().published)}</p>

                  <div class="chips">
                    <For each={paper().categories}>
                      {(category) => <span>{category}</span>}
                    </For>
                  </div>

                  <div class="actions">
                    <button
                      type="button"
                      disabled={busyAction() === paper().id}
                      onClick={() =>
                        void runAction(paper().id, {
                          saved: !paper().action.isSaved,
                        })
                      }
                    >
                      {paper().action.isSaved ? "Unsave" : "Save"}
                    </button>
                    <button
                      type="button"
                      disabled={busyAction() === paper().id}
                      onClick={() =>
                        void runAction(paper().id, {
                          hidden: !paper().action.isHidden,
                        })
                      }
                    >
                      {paper().action.isHidden ? "Unhide" : "Hide"}
                    </button>
                    <button
                      type="button"
                      disabled={busyAction() === paper().id}
                      onClick={() => void runAction(paper().id, { vote: 1 })}
                    >
                      Upvote
                    </button>
                    <button
                      type="button"
                      disabled={busyAction() === paper().id}
                      onClick={() => void runAction(paper().id, { vote: -1 })}
                    >
                      Downvote
                    </button>
                  </div>

                  <div class="links">
                    <a href={paper().arxivUrl} target="_blank" rel="noreferrer">
                      arXiv page
                    </a>
                    <Show when={paper().pdfUrl}>
                      {(url) => (
                        <a href={url()} target="_blank" rel="noreferrer">
                          PDF
                        </a>
                      )}
                    </Show>
                  </div>

                  <p class="summary">{paper().summary}</p>

                  <h3>Related Papers</h3>
                  <Show
                    when={paper().related.length > 0}
                    fallback={<p>No related papers yet.</p>}
                  >
                    <ul class="related-list">
                      <For each={paper().related}>
                        {(related) => (
                          <li>
                            <button
                              type="button"
                              onClick={() => setSelectedPaperId(related.id)}
                            >
                              {related.title}
                            </button>
                          </li>
                        )}
                      </For>
                    </ul>
                  </Show>
                </article>
              )}
            </Show>
          </Show>
        </section>
      </section>
    </main>
  );
};

export default App;
