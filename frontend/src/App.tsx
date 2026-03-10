import type {
  App as AppType,
  CategoryStat,
  Feed,
  PaperDetail,
  PaperListItem,
} from "@arpsiv/backend";
import { treaty } from "@elysiajs/eden";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import "./App.css";

const app = treaty<AppType>("localhost:3000");
const USER_ID = "default";

const App = () => {
  const [query, setQuery] = createSignal("");
  const [sort, setSort] = createSignal<"latest" | "relevant">("latest");
  const [selectedCategory, setSelectedCategory] = createSignal("");
  const [savedOnly] = createSignal(false);
  const [includeHidden] = createSignal(false);

  const [feeds, setFeeds] = createSignal<Feed[]>([]);
  const [selectedFeedId, setSelectedFeedId] = createSignal<string | "search">(
    "search",
  );
  const [feedStatus, setFeedStatus] = createSignal<
    "new" | "seen" | "dismissed"
  >("new");

  const [newFeedName, setNewFeedName] = createSignal("");
  const [newFeedQuery, setNewFeedQuery] = createSignal("");
  const [newFeedCategory, setNewFeedCategory] = createSignal("");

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

  const fetchFeeds = async () => {
    const { data, error: apiError } = await app.feeds.get({
      query: { userId: USER_ID },
    });
    if (!apiError && data) setFeeds(data.feeds);
  };

  const createFeed = async () => {
    if (!newFeedName()) return;
    const { error: apiError } = await app.feeds.post({
      userId: USER_ID,
      name: newFeedName(),
      query: newFeedQuery() || undefined,
      category: newFeedCategory() || undefined,
    });
    if (!apiError) {
      setNewFeedName("");
      setNewFeedQuery("");
      setNewFeedCategory("");
      await fetchFeeds();
    }
  };

  const deleteFeed = async (id: string) => {
    const { error: apiError } = await app.feeds({ id }).delete({
      query: { userId: USER_ID },
    });
    if (!apiError) {
      if (selectedFeedId() === id) setSelectedFeedId("search");
      await fetchFeeds();
    }
  };

  const fetchCategories = async () => {
    const { data, error: apiError } = await app.categories.get();
    if (apiError || !data) {
      setError("Failed to load categories.");
      return;
    }
    setCategories(data.categories);
  };

  const fetchPapers = async () => {
    setIsLoadingPapers(true);
    setError(null);

    const feedId = selectedFeedId();
    const result = await (feedId === "search"
      ? app.papers.get({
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
        })
      : app.feeds({ id: feedId }).papers.get({
          query: {
            userId: USER_ID,
            status: feedStatus(),
            limit: 30,
          },
        }));

    setIsLoadingPapers(false);

    if (result.error || !result.data) {
      setError("Failed to load papers.");
      setPapers([]);
      setSelectedPaperId(null);
      setSelectedPaper(null);
      return;
    }

    const { results } = result.data;
    setPapers(results);

    const currentSelection = selectedPaperId();
    const stillExists = currentSelection
      ? results.some((paper) => paper.id === currentSelection)
      : false;

    if (!stillExists) {
      const nextPaper = results[0];
      setSelectedPaperId(nextPaper ? nextPaper.id : null);
    }
  };

  const updateFeedStatus = async (
    paperId: string,
    status: "seen" | "dismissed",
  ) => {
    const feedId = selectedFeedId();
    if (feedId === "search") return;

    await app
      .feeds({ id: feedId })
      .papers({ paperId })
      .status.post(
        {
          status,
        },
        {
          query: { userId: USER_ID },
        },
      );
    await fetchPapers();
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
  void fetchFeeds();

  return (
    <main class="app-shell">
      <header class="top-bar">
        <h1>arψiv Inbox</h1>
        <p>Managed feeds + triage UI</p>
      </header>

      <section class="workspace">
        <aside class="feeds-panel">
          <h2>Feeds</h2>
          <div class="feed-list">
            <button
              type="button"
              class={`feed-item special ${selectedFeedId() === "search" ? "active" : ""}`}
              onClick={() => setSelectedFeedId("search")}
            >
              🔍 Quick Search
            </button>
            <For each={feeds()}>
              {(feed) => (
                <button
                  type="button"
                  class={`feed-item ${selectedFeedId() === feed.id ? "active" : ""}`}
                  onClick={() => setSelectedFeedId(feed.id)}
                >
                  {feed.name}
                </button>
              )}
            </For>
          </div>

          <div class="add-feed-form">
            <input
              placeholder="Feed Name"
              value={newFeedName()}
              onInput={(e) => setNewFeedName(e.currentTarget.value)}
            />
            <input
              placeholder="Keywords (Optional)"
              value={newFeedQuery()}
              onInput={(e) => setNewFeedQuery(e.currentTarget.value)}
            />
            <select
              value={newFeedCategory()}
              onChange={(e) => setNewFeedCategory(e.currentTarget.value)}
            >
              <option value="">All Categories</option>
              <For each={categories()}>
                {(category) => (
                  <option value={category.name}>{category.name}</option>
                )}
              </For>
            </select>
            <button type="button" onClick={createFeed}>
              Add Feed
            </button>
          </div>
        </aside>

        <aside class="left-panel">
          <Show
            when={selectedFeedId() === "search"}
            fallback={
              <div class="controls">
                <div class="row">
                  <select
                    value={feedStatus()}
                    onChange={(e) =>
                      setFeedStatus(
                        e.currentTarget.value as "new" | "seen" | "dismissed",
                      )
                    }
                  >
                    <option value="new">New</option>
                    <option value="seen">Seen</option>
                    <option value="dismissed">Dismissed</option>
                  </select>
                  <button
                    type="button"
                    class="danger"
                    onClick={() => {
                      const id = selectedFeedId();
                      if (id !== "search") deleteFeed(id);
                    }}
                  >
                    Delete Feed
                  </button>
                </div>
              </div>
            }
          >
            <div class="controls">
              <input
                type="search"
                value={query()}
                onInput={(event) => setQuery(event.currentTarget.value)}
                placeholder="Search topic, author..."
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
                  <option value="">Categories</option>
                  <For each={categories()}>
                    {(category) => (
                      <option value={category.name}>{category.name}</option>
                    )}
                  </For>
                </select>
              </div>
            </div>
          </Show>

          <div class="paper-list">
            <Show when={!isLoadingPapers()} fallback={<p>Loading...</p>}>
              <For each={papers()}>
                {(paper) => (
                  <button
                    type="button"
                    class={`paper-card ${selectedPaperId() === paper.id ? "active" : ""}`}
                    onClick={() => setSelectedPaperId(paper.id)}
                  >
                    <strong>{paper.title}</strong>
                    <span>{paper.authors.slice(0, 2).join(", ")}</span>
                    <span class="meta">
                      {paper.action.isSaved ? "Saved" : ""}
                    </span>
                  </button>
                )}
              </For>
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

                    <Show when={selectedFeedId() !== "search"}>
                      <button
                        type="button"
                        disabled={busyAction() === paper().id}
                        onClick={() => updateFeedStatus(paper().id, "seen")}
                      >
                        Mark Seen
                      </button>
                      <button
                        type="button"
                        disabled={busyAction() === paper().id}
                        onClick={() =>
                          updateFeedStatus(paper().id, "dismissed")
                        }
                      >
                        Dismiss
                      </button>
                    </Show>
                  </div>

                  <p class="summary">{paper().summary}</p>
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
