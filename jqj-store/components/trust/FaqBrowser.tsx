"use client";

import { useEffect, useState } from "react";

export type FaqSection = {
  title: string;
  questions: readonly { question: string; answer: string }[];
};

export default function FaqBrowser({
  sections,
}: {
  sections: readonly FaqSection[];
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const normalized = query.trim().toLowerCase();
  const filtered = sections
    .filter((section) => category === "All" || category === section.title)
    .map((section) => ({
      ...section,
      questions: section.questions.filter((item) =>
        `${item.question} ${item.answer}`.toLowerCase().includes(normalized),
      ),
    }))
    .filter((section) => section.questions.length > 0);
  const count = filtered.reduce(
    (total, section) => total + section.questions.length,
    0,
  );

  return (
    <div>
      <noscript>
        <p className="mb-4">
          Search requires JavaScript. You can still open every question below.
        </p>
      </noscript>
      <label className="support-field" htmlFor="faq-search">
        Search FAQs
        <input
          id="faq-search"
          disabled={!hydrated}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Try shipping, sizing, or returns"
        />
      </label>
      <div className="support-filters" role="group" aria-label="FAQ topics">
        {["All", ...sections.map((section) => section.title)].map((title) => (
          <button
            key={title}
            type="button"
            disabled={!hydrated}
            aria-pressed={category === title}
            onClick={() => setCategory(title)}
          >
            {title}
          </button>
        ))}
      </div>
      <p role="status" className="text-sm">
        {count} {count === 1 ? "answer" : "answers"} found
      </p>
      {filtered.map((section) => (
        <section className="support-faq-group" key={section.title}>
          <h2>{section.title}</h2>
          {section.questions.map((item) => (
            <details key={`${category}:${normalized}:${item.question}`}>
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </section>
      ))}
      {count === 0 && (
        <div className="support-panel mt-6">
          <h2>No matching answers</h2>
          <p>
            Try a different word or browse all questions. Customer care can help
            with anything not covered here.
          </p>
          <button
            type="button"
            className="support-button mt-4"
            onClick={() => {
              setQuery("");
              setCategory("All");
            }}
          >
            Show all FAQs
          </button>
        </div>
      )}
    </div>
  );
}
