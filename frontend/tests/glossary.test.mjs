import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  GlossaryPageClient,
  GlossaryView,
  findTermByLabel,
} from "../components/glossary/glossary-page.ts";

const sampleTerms = [
  {
    id: "agent",
    term: "Agent",
    aliases: ["ai agent", "agentic ai"],
    definition: "An LLM-based system that can use tools to complete tasks.",
    category: "AI",
    example: null,
    related_terms: ["tool", "llm"],
  },
  {
    id: "tool",
    term: "Tool",
    aliases: ["function"],
    definition: "A function an AI model can call to perform a task.",
    category: "AI",
    example: null,
    related_terms: ["agent", "llm"],
  },
  {
    id: "llm",
    term: "LLM",
    aliases: ["large language model"],
    definition: "A Large Language Model trained to understand and generate text.",
    category: "AI",
    example: "Ask an LLM to summarize a chapter.",
    related_terms: ["agent", "tool"],
  },
];

function renderView(props) {
  return renderToStaticMarkup(
    createElement(GlossaryView, {
      state: "ready",
      error: null,
      terms: sampleTerms,
      query: "",
      selectedTermId: "agent",
      onQueryChange: () => {},
      onSelectTerm: () => {},
      onRelatedTerm: () => {},
      onRetry: () => {},
      ...props,
    }),
  );
}

test("glossary renders loading skeletons and key sections", () => {
  const html = renderView({ state: "loading", terms: [], selectedTermId: null });
  assert.match(html, /AI glossary/);
  assert.match(html, /Search terms/);
  assert.match(html, /Loading glossary terms/);
  assert.match(html, /animate-pulse/);
});

test("glossary renders real backend terms and definitions", () => {
  const html = renderView();
  assert.match(html, /An LLM-based system that can use tools to complete tasks\./);
  assert.match(html, /A function an AI model can call to perform a task\./);
  assert.match(html, /A Large Language Model trained to understand and generate text\./);
  assert.match(html, /3 terms/);
  assert.match(html, /Also known as/);
  assert.match(html, /Related terms/);
  assert.match(
    renderView({ selectedTermId: "llm" }),
    /Ask an LLM to summarize a chapter\./,
  );
});

test("glossary detail renders the selected definition clearly", () => {
  const html = renderView({ selectedTermId: "llm" });
  assert.match(html, /aria-labelledby="glossary-detail-heading"/);
  assert.match(html, /aria-label="View agent"/);
  assert.match(html, /aria-label="View tool"/);
  assert.match(html, /large language model/);
  assert.equal(findTermByLabel(sampleTerms, "large language model")?.id, "llm");
  assert.equal(findTermByLabel(sampleTerms, "tool")?.id, "tool");
  assert.equal(findTermByLabel(sampleTerms, "unknown"), undefined);
});

test("glossary search state reflects the query and shows a friendly no-results state", () => {
  const html = renderView({ query: "biology", terms: [], selectedTermId: null });
  assert.match(html, /value="biology"/);
  assert.match(html, /No results found/);
  assert.match(html, /No terms match .*biology.*Try a term or alias/);
  assert.doesNotMatch(html, /Loading glossary terms/);
});

test("glossary shows honest empty and error states", () => {
  const emptyHtml = renderView({ terms: [], selectedTermId: null });
  assert.match(emptyHtml, /No glossary terms available/);

  const errorHtml = renderView({
    state: "error",
    error: "Something went wrong. Please try again.",
    terms: [],
    selectedTermId: null,
  });
  assert.match(errorHtml, /Couldn(?:'|&#x27;)t load glossary/);
  assert.match(errorHtml, /role="alert"/);
  assert.match(errorHtml, /Try again/);
});

test("glossary route renders the real page and client component", () => {
  const source = readFileSync(new URL("../app/glossary/page.tsx", import.meta.url), "utf8");
  assert.match(source, /GlossaryPageClient/);
  assert.doesNotMatch(source, /PagePlaceholder/);
  const clientHtml = renderToStaticMarkup(createElement(GlossaryPageClient));
  assert.match(clientHtml, /AI glossary/);
  assert.match(clientHtml, /Loading glossary terms/);
});

test("glossary client debounces search and loads real API data with cancellation", () => {
  const source = readFileSync(
    new URL("../components/glossary/glossary-page.ts", import.meta.url),
    "utf8",
  );
  assert.match(source, /setTimeout\(/);
  assert.match(source, /listGlossary\(query, controller\.signal\)/);
  assert.match(source, /controller\.abort\(\)/);
  assert.match(source, /apiClient\.listGlossary/);
});
