import type { App as AppType, QueryResult } from "@arpsiv/backend";
import { treaty } from "@elysiajs/eden";
import { createSignal, For } from "solid-js";

const app = treaty<AppType>("localhost:3000");

const App = () => {
  const [healthStatus, setHealthStatus] = createSignal("");
  const [searchResults, setSearchResults] = createSignal<QueryResult[]>([]);
  const [query, setQuery] = createSignal("");

  const fetchHealth = async () => {
    const { data, error } = await app.health.get();
    if (error) {
      console.error("Error fetching health status:", error);
      setHealthStatus("Error");
    } else {
      setHealthStatus(data.status);
    }
  };

  const fetchSearch = async () => {
    const { data, error } = await app.search.get({ query: { q: query() } });
    if (error) {
      console.error("Error fetching search results:", error);
      setSearchResults([]);
    } else {
      setSearchResults(data.results);
    }
  };

  return (
    <div>
      <h1>Backend API GUI</h1>

      <div>
        <h2>Health Check</h2>
        <button type="button" onClick={fetchHealth}>
          Check Health
        </button>
        <p>Status: {healthStatus()}</p>
      </div>

      <div>
        <h2>Search</h2>
        <input
          type="text"
          value={query()}
          onInput={(e) => setQuery(e.target.value)}
          placeholder="Enter search query"
        />
        <button type="button" onClick={fetchSearch}>
          Search
        </button>
        <ul>
          <For each={searchResults()}>
            {(result) => <li>{result.title}</li>}
          </For>
        </ul>
      </div>
    </div>
  );
};

export default App;
