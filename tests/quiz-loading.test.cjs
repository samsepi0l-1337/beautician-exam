const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const code = fs.readFileSync(require.resolve("../js/quiz.js"), "utf8");
const bank = {
  questions: [{ category: "theory", subCategory: "hair", question: "가상 문제", options: ["가", "나"], answerIndex: 0 }]
};
const concepts = {
  categories: [{ subCategories: [
    { subCategoryKey: "hair", subCategoryName: "모발" },
    { subCategoryKey: "empty", subCategoryName: "빈 중과목" }
  ] }]
};

function element() {
  return {
    hidden: true,
    disabled: true,
    style: {},
    listeners: {},
    children: [],
    addEventListener(name, fn) { this.listeners[name] = fn; },
    setAttribute() {},
    appendChild(child) { this.children.push(child); },
  };
}

async function openQuiz(search, { questionsOK = true, conceptsOK = true } = {}) {
  const els = new Map();
  const requests = [];
  const errors = [];
  let init;
  vm.runInNewContext(code, {
    URLSearchParams,
    window: { location: { search } },
    document: {
      addEventListener(_, fn) { init = fn; },
      getElementById(id) {
        if (!els.has(id)) els.set(id, element());
        return els.get(id);
      },
      createElement: element,
    },
    fetch: async url => {
      requests.push(url);
      const isBank = url === "data/questions.json";
      const ok = isBank ? questionsOK : conceptsOK;
      return { ok, status: ok ? 200 : 503, json: async () => isBank ? bank : concepts };
    },
    console: { error: (...args) => errors.push(args) },
  });
  init();
  await new Promise(resolve => setImmediate(resolve));
  return { els, requests, errors };
}

test("regular quiz does not download study concepts", async () => {
  for (const search of ["", "?sub=", "?other=hair"]) {
    const { els, requests } = await openQuiz(search);
    assert.equal(els.get("startQuizBtn").disabled, false);
    assert.deepEqual(requests, ["data/questions.json"]);
    assert.equal(els.get("quizPlay").hidden, true);
  }
});

test("a subcategory link opens its named question set", async () => {
  const { els, requests } = await openQuiz("?sub=hair");
  assert.deepEqual(requests, ["data/questions.json", "data/concepts.json"]);
  assert.equal(els.get("quizPlay").hidden, false);
  assert.equal(els.get("quizFilterBanner").textContent, "모발 문제");
  assert.equal(els.get("questionText").textContent, "가상 문제");
});

test("missing or empty subcategories keep their existing fallback", async () => {
  const unknown = await openQuiz("?sub=unknown");
  assert.equal(unknown.els.get("quizPlay").hidden, true);
  assert.equal(unknown.els.get("setupError").hidden, true);
  const empty = await openQuiz("?sub=empty");
  assert.equal(empty.els.get("quizPlay").hidden, true);
  assert.match(empty.els.get("setupError").textContent, /빈 중과목.*등록된 문제가 없습니다/);
});

test("failure of optional concepts still allows a normal quiz", async () => {
  const { els, errors } = await openQuiz("?sub=hair", { conceptsOK: false });
  assert.equal(els.get("startQuizBtn").disabled, false);
  assert.equal(els.get("quizPlay").hidden, true);
  assert.equal(errors.length, 1);
});

test("failure of the required question bank leaves start disabled", async () => {
  const { els, errors } = await openQuiz("", { questionsOK: false });
  assert.equal(els.get("startQuizBtn").disabled, true);
  assert.match(els.get("setupError").textContent, /문제 데이터를 불러오지 못했습니다/);
  assert.equal(errors.length, 1);
});
