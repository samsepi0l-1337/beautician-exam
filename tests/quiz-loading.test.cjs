const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const code = fs.readFileSync(require.resolve("../js/quiz.js"), "utf8");
const bank = {
  questions: [{ category: "theory", subCategory: "hair", question: "가상 문제", options: ["가", "나"], answerIndex: 0, explanation: "설명" }]
};
const labels = { hair: "모발", empty: "빈 중과목" };

function element() {
  const attrs = new Map();
  const classes = new Set();
  return {
    hidden: true,
    disabled: true,
    style: {},
    listeners: {},
    children: [],
    addEventListener(name, fn) { this.listeners[name] = fn; },
    set innerHTML(_) { this.children.length = 0; },
    setAttribute(name, val) { attrs.set(name, val); },
    getAttribute(name) { return attrs.get(name); },
    classList: { add: name => classes.add(name), contains: name => classes.has(name) },
    querySelectorAll(selector) {
      return this.children.filter(child => child.className?.split(" ").includes(selector.slice(1)));
    },
    querySelector(selector) { return this.querySelectorAll(selector)[0]; },
    appendChild(child) { this.children.push(child); },
  };
}

async function openQuiz(search, { questionsOK = true, labelsOK = true } = {}) {
  const els = new Map();
  const requests = [];
  const errors = [];
  let init;
  vm.runInNewContext(code, {
    URLSearchParams,
    Math: Object.assign(Object.create(Math), { random: () => 0 }),
    window: { location: { search }, confirm: () => true },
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
      const ok = isBank ? questionsOK : labelsOK;
      assert.ok(isBank || url === "data/quiz-labels.json", `unexpected request: ${url}`);
      const data = isBank ? bank : labels;
      return { ok, status: ok ? 200 : 503, json: async () => data };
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
  assert.deepEqual(requests, ["data/questions.json", "data/quiz-labels.json"]);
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

test("failure of optional category labels still allows a normal quiz", async () => {
  const { els, errors } = await openQuiz("?sub=hair", { labelsOK: false });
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

test("shuffled answer grades the displayed option and retry uses the original bank", async () => {
  const { els, requests } = await openQuiz("?sub=hair");
  const click = (id) => els.get(id).listeners.click();
  const options = () => els.get("optionsList").children;
  assert.deepEqual(options().map(btn => btn.querySelector(".option-text").textContent), ["나", "가"]);
  assert.equal(els.get("nextQuestionBtn").disabled, true);

  options()[1].listeners.click();
  assert.equal(els.get("quizScore").textContent, 1);
  assert.ok(options()[1].classList.contains("is-correct"));
  assert.equal(els.get("explanationText").textContent, "설명");
  assert.equal(els.get("explanationBox").hidden, false);
  assert.equal(els.get("nextQuestionBtn").disabled, false);
  click("nextQuestionBtn");
  assert.match(els.get("resultScoreText").textContent, /1개 정답/);

  click("retryQuizBtn");
  assert.equal(els.get("quizScore").textContent, 0);
  assert.equal(els.get("explanationBox").hidden, true);
  assert.equal(els.get("nextQuestionBtn").disabled, true);
  options()[0].listeners.click();
  assert.ok(options()[0].classList.contains("is-incorrect"));
  assert.equal(els.get("quizScore").textContent, 0);
  assert.equal(els.get("explanationText").textContent, "설명");
  click("quitQuizBtn");
  click("retryQuizBtn");
  assert.equal(els.get("quizSetup").hidden, false);
  assert.equal(els.get("quizPlay").hidden, true);
  assert.equal(requests.length, 2);
  assert.deepEqual(bank.questions[0].options, ["가", "나"]);
  assert.equal(bank.questions[0].answerIndex, 0);
});

test("published labels exactly match the concept source and cover all questions", () => {
  const path = require.resolve("../data/quiz-labels.json");
  assert.equal(fs.readFileSync(path, "utf8"), require("../scripts/generate-quiz-labels.cjs"));
  const deployed = require(path);
  for (const { subCategory } of require("../data/questions.json").questions) {
    assert.ok(Object.hasOwn(deployed, subCategory) && deployed[subCategory], subCategory);
  }
});
