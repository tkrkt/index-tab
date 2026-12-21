const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const tabsScript = fs.readFileSync(
  path.join(__dirname, "..", "tabs.js"),
  "utf8"
);

function createElement(dataset = {}) {
  const listeners = new Map();
  return {
    dataset,
    value: "",
    style: {},
    classList: {
      add() {},
      remove() {},
    },
    addEventListener(type, listener) {
      const registered = listeners.get(type) || [];
      registered.push(listener);
      listeners.set(type, registered);
    },
    listeners,
  };
}

function loadTabsScript({ currentTab = null, tabs = [] } = {}) {
  const elementsBySelector = new Map();
  const elementsById = new Map();
  const document = {
    activeElement: null,
    title: "",
    body: { style: {} },
    head: {
      appendChild() {},
    },
    addEventListener() {},
    createElement() {
      return createElement();
    },
    getElementById(id) {
      return elementsById.get(id) || null;
    },
    querySelector() {
      return null;
    },
    querySelectorAll(selector) {
      return elementsBySelector.get(selector) || [];
    },
  };
  const chrome = {
    i18n: {
      getMessage(key) {
        return key === "defaultTabTitle" ? "Index Tab" : "";
      },
    },
    runtime: {
      getURL(path = "") {
        return `chrome-extension://test/${path}`;
      },
    },
    storage: {
      local: {
        async get() {
          return {};
        },
      },
    },
    tabs: {
      async getCurrent() {
        return currentTab;
      },
      async query() {
        return tabs;
      },
    },
  };
  const context = vm.createContext({
    chrome,
    clearTimeout,
    console,
    document,
    setTimeout,
    URL,
    window: { location: { href: "chrome-extension://test/tabs.html" } },
  });

  vm.runInContext(tabsScript, context, { filename: "tabs.js" });

  return {
    context,
    document,
    elementsById,
    elementsBySelector,
    run(source) {
      return vm.runInContext(source, context);
    },
  };
}

test("color picker setup does not register duplicate click handlers", async () => {
  const colorButton = createElement({ color: "#4285f4" });
  const { elementsBySelector, run } = loadTabsScript();
  elementsBySelector.set(".color-button", [colorButton]);

  run("setupColorPicker(); setupColorPicker();");
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(colorButton.listeners.get("click").length, 1);
});

test("title editor setup does not register duplicate input handlers", async () => {
  const titleInput = createElement();
  const { elementsById, run } = loadTabsScript();
  elementsById.set("pageTitle", titleInput);

  await run("Promise.all([setupTitleEditor(), setupTitleEditor()])");

  assert.equal(titleInput.listeners.get("input").length, 1);
  assert.equal(titleInput.listeners.get("compositionstart").length, 1);
  assert.equal(titleInput.listeners.get("compositionend").length, 1);
});

test("right tab list ends before the next extension page", async () => {
  const indexTab = {
    id: 1,
    index: 0,
    url: "chrome-extension://test/tabs.html",
  };
  const tabs = [
    indexTab,
    { id: 2, index: 1, url: "https://example.com/one" },
    { id: 3, index: 2, url: "https://example.com/two" },
    { id: 4, index: 3, url: "chrome-extension://test/tabs.html?t=Next" },
    { id: 5, index: 4, url: "https://example.com/three" },
  ];
  const { run } = loadTabsScript({ currentTab: indexTab, tabs });

  const result = await run("getRightTabs()");

  assert.deepEqual(
    Array.from(result, (tab) => tab.id),
    [2, 3]
  );
});
