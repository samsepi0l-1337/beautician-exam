const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");
const source = readFileSync(path.join(__dirname, "../js/study.js"), "utf8");
const data = JSON.parse(readFileSync(path.join(__dirname, "../data/concepts.json"), "utf8"));

async function render(input, hash = "") {
  const toc = { innerHTML: "", querySelectorAll: () => [], addEventListener() {} };
  const content = { innerHTML: "", addEventListener() {} };
  const errors = [];
  const context = {
    document: {
      readyState: "complete",
      getElementById: (id) => id === "studyToc" ? toc : content,
    },
    window: { location: { hash }, addEventListener() {}, console: {} },
    console: { error: (...args) => errors.push(args) },
    fetch: async (url) => {
      assert.equal(url, "data/concepts.json");
      return { ok: true, json: async () => input };
    },
  };
  vm.runInNewContext(source, context, { filename: "study.js" });
  await new Promise(setImmediate);
  assert.deepEqual(errors, []);
  return { toc: toc.innerHTML, content: content.innerHTML };
}

function fixture(categoryKey) {
  return { categories: [{
    categoryKey, categoryName: "Example",
    subCategories: [{
      subCategoryKey: "sample", subCategoryName: "Sample",
      concepts: [{ title: "Example", body: "A & B", summary: "", examPoints: [] }],
    }],
  }] };
}

test("generated concept identifiers preserve literal punctuation in attributes", async () => {
  const result = await render(fixture('A & "B"'));
  const id = "concept-A &amp; &quot;B&quot;-0-0";
  assert.equal(result.toc.split('href="#' + id + '"').length - 1, 2);
  assert.ok(result.toc.includes('data-concept-id="' + id + '"'));
  assert.ok(result.content.includes('id="' + id + '"'));
  assert.ok(result.content.includes("A &amp; B"));
});

test("unknown category names use the fallback palette", async () => {
  const result = await render(fixture("constructor"));
  assert.ok(result.toc.includes("var(--accent)"));
  assert.ok(result.content.includes("var(--accent)"));
});

test("all current concept links open their matching reader", async () => {
  for (const cat of data.categories) {
    for (const [s, sub] of cat.subCategories.entries()) {
      for (const [i] of sub.concepts.entries()) {
        const id = "concept-" + cat.categoryKey + "-" + s + "-" + i;
        const result = await render(data, "#" + id);
        assert.ok(result.toc.includes('href="#' + id + '"'));
        assert.ok(result.content.includes('id="' + id + '"'));
        assert.ok(result.content.includes("reader-quiz-btn"));
      }
    }
  }
});
