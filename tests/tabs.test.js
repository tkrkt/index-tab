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
  const classes = new Set();
  const children = [];
  let html = "";
  return {
    dataset,
    value: "",
    style: {},
    children,
    set className(value) {
      classes.clear();
      value.split(/\s+/).filter(Boolean).forEach((name) => classes.add(name));
    },
    get className() {
      return [...classes].join(" ");
    },
    set innerHTML(value) {
      html = value;
      children.length = 0;
    },
    get innerHTML() { return html; },
    classList: {
      add(...names) { names.forEach((name) => classes.add(name)); },
      remove(...names) { names.forEach((name) => classes.delete(name)); },
      contains(name) { return classes.has(name); },
      toggle(name, force) {
        if (force ?? !classes.has(name)) classes.add(name);
        else classes.delete(name);
      },
    },
    appendChild(child) { children.push(child); },
    setAttribute() {},
    querySelectorAll(selector) {
      if (selector === ".tab-item") {
        return children.filter((child) => child.classList.contains("tab-item"));
      }
      if (selector === "button") return children;
      return [];
    },
    contains(child) { return children.includes(child); },
    focus() {},
    getBoundingClientRect() { return { top: 0, bottom: 100, height: 100, width: 100 }; },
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
  const messages = [];
  const documentListeners = new Map();
  const document = {
    activeElement: null,
    title: "",
    body: { style: {} },
    head: {
      appendChild() {},
    },
    addEventListener(type, listener) {
      const listeners = documentListeners.get(type) || [];
      listeners.push(listener);
      documentListeners.set(type, listeners);
    },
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
      async sendMessage(message) {
        messages.push(message);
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
    history: {
      replaceState(_state, _title, url) {
        context.window.location.href = url;
      },
    },
    setTimeout,
    URL,
    window: {
      location: { href: "chrome-extension://test/tabs.html" },
      innerWidth: 800,
      innerHeight: 600,
      addEventListener() {},
    },
  });

  vm.runInContext(tabsScript, context, { filename: "tabs.js" });

  return {
    context,
    chrome,
    document,
    documentListeners,
    elementsById,
    elementsBySelector,
    messages,
    run(source) {
      return vm.runInContext(source, context);
    },
  };
}

test("notifies the background after changing the Index Tab URL", () => {
  const { context, messages, run } = loadTabsScript();
  run('replaceIndexTabUrlParamsInPlace({ t: "Updated" })');
  assert.equal(new URL(context.window.location.href).searchParams.get("t"), "Updated");
  assert.equal(messages.length, 1);
  assert.equal(messages[0].type, "index-tab-url-updated");
});

test("color dropdown setup does not register duplicate click handlers", async () => {
  const { elementsById, run } = loadTabsScript();
  for (const id of ["colorPickerDropdownButton", "colorPickerDropdownMenu", "colorIndicator"]) {
    elementsById.set(id, createElement());
  }

  run("setupColorPickerDropdown(); setupColorPickerDropdown();");
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(elementsById.get("colorPickerDropdownButton").listeners.get("click").length, 1);
  assert.equal(elementsById.get("colorPickerDropdownMenu").listeners.get("click").length, 1);
});

test("background accent follows the selected Index Tab color", () => {
  const f = loadTabsScript();
  const properties = {};
  f.document.documentElement = {
    style: { setProperty(name, value) { properties[name] = value; } },
  };
  f.run('setBackgroundColor("#ea4335")');
  assert.equal(properties["--index-tab-accent-rgb"], "234 67 53");
  f.run('setBackgroundColor("#abc")');
  assert.equal(properties["--index-tab-accent-rgb"], "170 187 204");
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

function createTabListFixture() {
  const indexTab = { id: 1, index: 0, url: "chrome-extension://test/tabs.html" };
  const tabs = [
    indexTab,
    ...[2, 3, 4, 5].map((id, index) => ({
      id, index: index + 1, url: `https://example.com/${id}`,
    })),
    { id: 6, index: 5, url: "chrome-extension://test/tabs.html" },
    { id: 7, index: 6, url: "https://example.com/7" },
    { id: 8, index: 7, url: "chrome-extension://test/tabs.html" },
  ];
  const fixture = loadTabsScript({ currentTab: indexTab, tabs });
  const tabList = createElement();
  fixture.elementsById.set("tabList", tabList);
  fixture.chrome.tabs.update = async () => {};
  fixture.chrome.tabs.move = async (id, { index }) => {
    const from = tabs.findIndex((tab) => tab.id === id);
    const [tab] = tabs.splice(from, 1);
    tabs.splice(index, 0, tab);
    tabs.forEach((item, position) => { item.index = position; });
  };
  const render = () => {
    fixture.context.visibleTabs = tabs.filter((tab) => [2, 3, 4, 5].includes(tab.id));
    fixture.run("displayTabs(visibleTabs)");
  };
  const item = (id) => tabList.children.find((child) => Number(child.dataset.tabId) === id);
  const click = (id, shiftKey = false) => item(id).listeners.get("click")[0]({
    shiftKey, target: { closest: () => null }, preventDefault() {},
  });
  const drag = (id) => {
    const transfer = { setData() {}, effectAllowed: "" };
    item(id).listeners.get("dragstart")[0]({
      target: { closest: () => null }, dataTransfer: transfer,
    });
  };
  return { ...fixture, tabs, tabList, render, item, click, drag };
}

test("search filters child tabs by title or URL and follows tab updates", async () => {
  const f = createTabListFixture();
  const search = createElement();
  f.elementsById.set("tabSearch", search);
  f.tabs[1].title = "First Example";
  f.tabs[2].url = "https://MATCH.example/page";
  f.tabs[3].title = "Another example";
  f.tabs[4].url = undefined;

  search.value = " ExAmPlE ";
  await f.run("updateTabList()");
  assert.deepEqual(f.tabList.children.map((item) => Number(item.dataset.tabId)), [2, 3, 4]);

  f.tabs[1].title = "Changed";
  f.tabs[1].url = "https://other.test";
  await f.run("updateTabList()");
  assert.deepEqual(f.tabList.children.map((item) => Number(item.dataset.tabId)), [3, 4]);

  search.value = "missing";
  await f.run("updateTabList()");
  assert.match(f.tabList.innerHTML, /No matching tabs/);
  search.value = "";
  await f.run("updateTabList()");
  assert.deepEqual(f.tabList.children.map((item) => Number(item.dataset.tabId)), [2, 3, 4, 5]);
});

test("search input refreshes the list and is cleared when the screen narrows", async () => {
  const f = createTabListFixture();
  const search = createElement();
  const media = createElement();
  f.elementsById.set("tabSearch", search);
  f.context.window.matchMedia = (query) => {
    assert.equal(query, "(max-width: 500px)");
    return media;
  };
  f.run("setupTabSearch()");

  search.value = "/3";
  search.listeners.get("input")[0]();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(f.tabList.children.map((item) => Number(item.dataset.tabId)), [3]);

  media.listeners.get("change")[0]({ matches: true });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(search.value, "");
  assert.deepEqual(f.tabList.children.map((item) => Number(item.dataset.tabId)), [2, 3, 4, 5]);
});

test("hiding the header clears search instead of filtering an inaccessible list", () => {
  const f = createTabListFixture();
  const search = createElement();
  search.value = "missing";
  f.elementsById.set("tabSearch", search);
  f.run("hideHeaderForCurrentTabList = true");
  f.render();
  assert.equal(search.value, "");
  assert.equal(f.tabList.children.length, 4);
});

function createContextMenuFixture() {
  const indexTab = { id: 1, index: 0, windowId: 7, url: "chrome-extension://test/tabs.html" };
  const targetTab = { id: 2, index: 3, windowId: 7, pinned: true, url: "https://example.com" };
  const fixture = loadTabsScript({ currentTab: indexTab, tabs: [indexTab, targetTab] });
  const tabList = createElement();
  const indexTabBar = createElement();
  const indexItem = createElement({ tabId: "3" });
  indexItem.className = "index-tab";
  indexItem.closest = (selector) => selector === ".index-tab" ? indexItem : null;
  indexTabBar.appendChild(indexItem);
  const item = createElement({ tabId: "2" });
  item.className = "tab-item";
  item.closest = (selector) => selector === ".tab-item" ? item : null;
  tabList.appendChild(item);
  const menu = createElement();
  menu.hidden = true;
  const specs = [
    ["tab", "new-tab"], ["tab", "add-index"], ["tab", "reload"],
    ["tab", "duplicate"], ["tab", "close"], ["blank", "new-tab"],
    ["blank", "restore"], ["index", "reload-children"], ["index", "discard-children"],
    ["index", "close-tab"], ["index", "close-all"],
  ];
  const buttons = specs.map(([context, action]) => {
    const button = createElement({ context, action });
    button.closest = () => button;
    button.focus = () => { fixture.document.activeElement = button; };
    menu.appendChild(button);
    return button;
  });
  menu.focus = () => { fixture.document.activeElement = menu; };
  fixture.elementsById.set("tabList", tabList);
  fixture.elementsById.set("indexTabBar", indexTabBar);
  fixture.elementsById.set("tabContextMenu", menu);
  fixture.chrome.sessions = { async getRecentlyClosed() { return []; } };
  fixture.run("setupTabContextMenu()");
  const open = (target, y = 150) => {
    const event = {
      target, clientX: 790, clientY: y, prevented: false,
      preventDefault() { this.prevented = true; },
    };
    fixture.documentListeners.get("contextmenu")[0](event);
    return event;
  };
  const click = (context, action) => menu.listeners.get("click")[0]({
    target: buttons.find((button) => button.dataset.context === context && button.dataset.action === action),
  });
  return { ...fixture, tabList, item, indexItem, menu, buttons, open, click };
}

test("tab context menu performs actions on the current target in its window", async () => {
  const f = createContextMenuFixture();
  const calls = [];
  f.chrome.tabs.create = async (options) => { calls.push(["create", { ...options }]); };
  f.chrome.tabs.get = async () => ({ id: 2, index: 4, windowId: 7, pinned: true });
  f.chrome.tabs.reload = async (id) => { calls.push(["reload", id]); };
  f.chrome.tabs.duplicate = async (id) => { calls.push(["duplicate", id]); };
  f.chrome.tabs.remove = async (id) => { calls.push(["remove", id]); };
  f.context.calls = calls;
  f.run("addIndexTabAtPosition = async (...args) => calls.push(['index', ...args])");

  assert.equal(f.open(f.item).prevented, true);
  assert.equal(f.menu.style.left, "700px");
  assert.equal(f.buttons.filter((button) => !button.hidden).length, 5);
  await f.click("tab", "new-tab");
  for (const action of ["add-index", "reload", "duplicate", "close"]) {
    f.open(f.item);
    await f.click("tab", action);
  }
  assert.deepEqual(calls.map((call) => Array.from(call)), [
    ["create", { index: 4, windowId: 7, active: true }],
    ["index", 4, 7, true],
    ["reload", 2], ["duplicate", 2], ["remove", 2],
  ]);
});

test("context menu respects the setting and only opens in lower blank space", () => {
  const f = createContextMenuFixture();
  assert.equal(f.open(f.tabList, 50).prevented, false);
  assert.equal(f.open(f.tabList, 150).prevented, true);
  assert.equal(f.buttons.filter((button) => !button.hidden).length, 2);
  f.run('customContextMenu = "disabled"');
  assert.equal(f.open(f.item).prevented, false);
  assert.equal(f.open(f.indexItem).prevented, false);
  assert.equal(f.menu.hidden, true);
});

test("context menu starts without a focused item and supports arrow navigation", () => {
  const f = createContextMenuFixture();
  const press = (key) => {
    const event = {
      key, prevented: false,
      preventDefault() { this.prevented = true; },
      stopPropagation() {},
    };
    f.documentListeners.get("keydown")[0](event);
    assert.equal(event.prevented, true);
  };

  for (const [target, context] of [[f.item, "tab"], [f.indexItem, "index"], [f.tabList, "blank"]]) {
    f.open(target);
    assert.equal(f.document.activeElement, f.menu);
    const available = f.buttons.filter((button) => button.dataset.context === context && !button.disabled);
    press("ArrowDown");
    assert.equal(f.document.activeElement, available[0]);
    press("ArrowUp");
    assert.equal(f.document.activeElement, available[available.length - 1]);
    f.open(target);
    press("ArrowUp");
    assert.equal(f.document.activeElement, available[available.length - 1]);
    press("Escape");
    assert.equal(f.menu.hidden, true);
  }
});

test("index context menu matches dropdown actions except settings and the side panel", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "tabs.html"), "utf8");
  const dropdown = html.match(/<div id="menuDropdownMenu"[\s\S]*?<\/div>/)[0];
  const menu = html.match(/<div id="tabContextMenu"[\s\S]*?<\/div>/)[0];
  const dropdownActions = [...dropdown.matchAll(/data-action="([^"]+)"/g)]
    .map((match) => match[1]).filter((action) => !["settings", "toggle-sidepanel"].includes(action));
  const indexActions = [...menu.matchAll(/data-context="index" data-action="([^"]+)"/g)]
    .map((match) => match[1]);
  assert.deepEqual(indexActions, dropdownActions);
});

test("index context menu applies actions to the selected group without changing the active group", async () => {
  const f = createContextMenuFixture();
  const tabs = [
    { id: 1, index: 0, windowId: 7, url: "chrome-extension://test/tabs.html" },
    { id: 2, index: 1, windowId: 7, url: "https://example.com/active" },
    { id: 3, index: 2, windowId: 7, url: "chrome-extension://test/tabs.html?t=other" },
    { id: 4, index: 3, windowId: 7, url: "https://example.com/child" },
    { id: 5, index: 4, windowId: 7, url: "chrome-extension://test/tabs.html" },
    { id: 6, index: 5, windowId: 7, url: "https://example.com/other" },
  ];
  const calls = [];
  f.chrome.tabs.query = async () => tabs;
  f.chrome.tabs.reload = async (id) => calls.push(["reload", id]);
  f.chrome.tabs.discard = async (id) => calls.push(["discard", id]);
  f.chrome.tabs.remove = async (id) => calls.push(["remove", Array.isArray(id) ? Array.from(id) : id]);
  f.chrome.tabs.update = async (id) => calls.push(["activate", id]);
  f.context.confirm = () => true;

  assert.equal(f.open(f.indexItem).prevented, true);
  assert.deepEqual(f.buttons.filter((button) => !button.hidden).map((button) => button.dataset.action),
    ["reload-children", "discard-children", "close-tab", "close-all"]);
  await f.click("index", "reload-children");
  for (const action of ["discard-children", "close-tab", "close-all"]) {
    f.open(f.indexItem);
    await f.click("index", action);
  }
  assert.deepEqual(calls, [
    ["reload", 4], ["discard", 4], ["remove", 3], ["remove", [3, 4]],
  ]);
});

test("index context menu respects confirmation", async () => {
  const f = createContextMenuFixture();
  f.context.confirm = () => false;
  f.chrome.tabs.query = async () => [
    { id: 3, index: 0, windowId: 7, url: "chrome-extension://test/tabs.html" },
  ];
  let removed = false;
  f.chrome.tabs.remove = async () => { removed = true; };
  f.open(f.indexItem);
  await f.click("index", "close-all");
  assert.equal(removed, false);
});

test("index context menu closes the current group in the side panel's bound window", async () => {
  const f = createContextMenuFixture();
  const tabs = [
    { id: 1, index: 0, windowId: 7, url: "chrome-extension://test/tabs.html" },
    { id: 2, index: 1, windowId: 7, url: "https://example.com/left" },
    { id: 3, index: 2, windowId: 7, url: "chrome-extension://test/tabs.html" },
    { id: 4, index: 3, windowId: 7, url: "https://example.com/active" },
    { id: 5, index: 4, windowId: 7, url: "chrome-extension://test/tabs.html" },
  ];
  const calls = [];
  f.chrome.tabs.getCurrent = async () => null;
  f.chrome.tabs.query = async (options) => {
    calls.push(["query", { ...options }]);
    return options.active ? [tabs[3]] : tabs;
  };
  f.chrome.tabs.get = async (id) => tabs.find((tab) => tab.id === id);
  f.chrome.tabs.update = async (id) => calls.push(["activate", id]);
  f.chrome.tabs.remove = async (ids) => calls.push(["remove", Array.from(ids)]);
  f.chrome.windows = {
    async getCurrent() { return { id: 7 }; },
    async update(id) { calls.push(["focus", id]); },
  };
  f.context.confirm = () => true;
  f.open(f.indexItem);
  await f.click("index", "close-all");

  assert.ok(calls.some(([type, options]) => type === "query" && options.windowId === 7));
  assert.deepEqual(calls.filter(([type]) => type !== "query"), [
    ["focus", 7], ["activate", 1], ["remove", [3, 4]],
  ]);
});

test("blank menu restores the latest closed tab and ignores stale session results", async () => {
  const f = createContextMenuFixture();
  let resolveSessions;
  const restored = [];
  f.chrome.sessions.getRecentlyClosed = () => new Promise((resolve) => { resolveSessions = resolve; });
  f.chrome.sessions.restore = async (id) => { restored.push(id); };
  const restore = f.buttons.find((button) => button.dataset.action === "restore");

  f.open(f.tabList);
  assert.equal(restore.disabled, true);
  f.open(f.item);
  resolveSessions([{ tab: { sessionId: "stale" } }]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(restore.disabled, true);

  f.open(f.tabList);
  resolveSessions([{ window: {} }, { tab: { sessionId: "recent" } }]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(restore.disabled, false);
  await f.click("blank", "restore");
  assert.deepEqual(restored, ["recent"]);
  assert.equal(f.menu.hidden, true);
});

test("blank menu adds a tab after the last tab in the current group", async () => {
  const f = createTabListFixture();
  const calls = [];
  f.tabs.forEach((tab) => { tab.windowId = 7; });
  f.chrome.tabs.create = async (options) => { calls.push({ ...options }); };
  await f.run("createNewTabAtEndOfCurrentIndexGroup()");
  assert.deepEqual(calls, [{ index: 5, windowId: 7, active: true }]);
});

test("custom context menu setting persists and loads", async () => {
  const f = loadTabsScript();
  for (const id of ["settingsModal", "settingsPopup", "closeSettingsButton", "iconClickAction", "newIndexTabColor", "tabListWheelBehavior", "customContextMenu"]) {
    f.elementsById.set(id, createElement());
  }
  const saved = {};
  f.chrome.storage.local.set = async (values) => Object.assign(saved, values);
  f.chrome.storage.local.get = async () => saved;
  f.run("setupSettingsPopup()");
  const select = f.elementsById.get("customContextMenu");
  await select.listeners.get("change")[0]({ target: { value: "disabled" } });
  assert.equal(saved.customContextMenu, "disabled");
  await f.run("loadSettings()");
  assert.equal(select.value, "disabled");
  assert.equal(f.run("customContextMenu"), "disabled");
});

test("theme setting persists and loads", async () => {
  const f = loadTabsScript();
  f.document.documentElement = { dataset: {}, style: {} };
  let systemDark = false;
  f.context.window.matchMedia = () => ({ matches: systemDark });
  for (const id of ["settingsModal", "settingsPopup", "closeSettingsButton", "iconClickAction", "newIndexTabColor", "tabListWheelBehavior", "customContextMenu", "theme"]) {
    f.elementsById.set(id, createElement());
  }
  const saved = {};
  f.chrome.storage.local.set = async (values) => Object.assign(saved, values);
  f.chrome.storage.local.get = async () => saved;
  f.run("setupSettingsPopup()");
  const select = f.elementsById.get("theme");
  await f.run("loadSettings()");
  assert.equal(select.value, "system");
  assert.equal(f.document.documentElement.dataset.theme, "light");
  systemDark = true;
  f.run("applyTheme()");
  assert.equal(f.document.documentElement.dataset.theme, "dark");
  for (const [value, expected] of [["light", "light"], ["dark", "dark"], ["system", "dark"]]) {
    await select.listeners.get("change")[0]({ target: { value } });
    assert.equal(saved.theme, value);
    assert.equal(f.document.documentElement.dataset.theme, expected);
  }
  await select.listeners.get("change")[0]({ target: { value: "dark" } });
  await f.run("loadSettings()");
  assert.equal(select.value, "dark");
  assert.equal(f.run("themeSetting"), "dark");
});

test("index tab insertion uses the selected window and preserves pinned placement", async () => {
  const f = loadTabsScript({ currentTab: { id: 1, windowId: 7 } });
  let created;
  f.chrome.tabs.create = async (options) => { created = { ...options }; return { id: 9 }; };
  f.chrome.tabs.update = async () => {};
  f.run('getNextIndexTabColor = async () => "#4285f4"; requestUpdateIndexTabBarNow = async () => {}');
  await f.run("addIndexTabAtPosition(4, 7, true)");
  assert.equal(created.index, 4);
  assert.equal(created.windowId, 7);
  assert.equal(created.pinned, true);
});

test("shift-click selects a range without activating and survives a redraw", async () => {
  const f = createTabListFixture();
  const activated = [];
  f.chrome.tabs.update = async (id) => { activated.push(id); };
  f.render();
  await f.click(3);
  await f.click(5, true);
  assert.deepEqual(activated, [3]);
  assert.deepEqual(
    f.tabList.children.filter((item) => item.classList.contains("selected-tab")).map((item) => Number(item.dataset.tabId)),
    [3, 4, 5]
  );
  f.render();
  await f.click(2, true);
  assert.deepEqual(
    f.tabList.children.filter((item) => item.classList.contains("selected-tab")).map((item) => Number(item.dataset.tabId)),
    [2, 3]
  );
  await f.click(4);
  assert.equal(f.tabList.children.some((item) => item.classList.contains("selected-tab")), false);
  assert.deepEqual(activated, [3, 4]);
});

test("first shift-click uses the active tab as its anchor", async () => {
  const f = createTabListFixture();
  f.tabs.find((tab) => tab.id === 4).active = true;
  f.render();
  await f.click(2, true);
  assert.deepEqual(
    f.tabList.children.filter((item) => item.classList.contains("selected-tab")).map((item) => Number(item.dataset.tabId)),
    [2, 3, 4]
  );
});

test("selected tabs reorder in either direction and survive dragend before drop finishes", async () => {
  for (const [anchor, end, target, clientY, expected] of [
    [2, 3, 5, 75, [1, 4, 5, 2, 3, 6, 7, 8]],
    [4, 5, 2, 25, [1, 4, 5, 2, 3, 6, 7, 8]],
  ]) {
    const f = createTabListFixture();
    f.render();
    await f.click(anchor);
    await f.click(end, true);
    f.drag(end);
    const drop = f.item(target).listeners.get("drop")[0]({ preventDefault() {}, clientY });
    f.item(end).listeners.get("dragend")[0]();
    await drop;
    assert.deepEqual(f.tabs.map((tab) => tab.id), expected);
  }
});

test("dragging an unselected tab clears the selection and moves only that tab", async () => {
  const f = createTabListFixture();
  f.render();
  await f.click(2);
  await f.click(3, true);
  f.drag(5);
  assert.equal(f.tabList.children.some((item) => item.classList.contains("selected-tab")), false);
  await f.item(2).listeners.get("drop")[0]({ preventDefault() {}, clientY: 25 });
  assert.deepEqual(f.tabs.map((tab) => tab.id), [1, 5, 2, 3, 4, 6, 7, 8]);
});

test("selected tabs move to index group end in order, including at the window end", async () => {
  for (const [target, expected] of [
    [6, [1, 4, 5, 6, 7, 2, 3, 8]],
    [8, [1, 4, 5, 6, 7, 8, 2, 3]],
  ]) {
    const f = createTabListFixture();
    f.render();
    await f.click(2);
    await f.click(3, true);
    f.drag(3);
    f.context.targetId = target;
    await f.run("moveTabsToIndexTabGroupEnd(getDraggedTabIds(3), targetId)");
    assert.deepEqual(f.tabs.map((tab) => tab.id), expected);
  }
});

test("dropping a selection on an Index Tab moves the whole selection", async () => {
  const f = createTabListFixture();
  const bar = createElement();
  f.elementsById.set("indexTabBar", bar);
  f.render();
  await f.run("updateIndexTabBar()");
  await f.click(2);
  await f.click(3, true);
  f.drag(3);
  const target = bar.children.find((child) => Number(child.dataset.tabId) === 6);
  const drop = target.listeners.get("drop")[0]({
    preventDefault() {},
    dataTransfer: { getData: () => "3" },
  });
  f.item(3).listeners.get("dragend")[0]();
  await drop;
  assert.deepEqual(f.tabs.map((tab) => tab.id), [1, 4, 5, 6, 7, 2, 3, 8]);
});

test("dropping on the blank Index Tab bar keeps the selection across async lookup", async () => {
  const f = createTabListFixture();
  const bar = createElement();
  f.elementsById.set("indexTabBar", bar);
  f.render();
  f.run("setupIndexTabBarDropTarget()");
  await f.click(2);
  await f.click(3, true);
  f.drag(3);
  const drop = bar.listeners.get("drop")[0]({
    target: { closest: () => null },
    preventDefault() {},
    dataTransfer: { getData: () => "3" },
  });
  f.item(3).listeners.get("dragend")[0]();
  await drop;
  assert.deepEqual(f.tabs.map((tab) => tab.id), [1, 4, 5, 2, 3, 6, 7, 8]);
});

test("a single tab can still move to an earlier Index Tab", async () => {
  const f = createTabListFixture();
  await f.run("moveTabsToIndexTabGroupEnd([7], 1)");
  assert.deepEqual(f.tabs.map((tab) => tab.id), [1, 2, 3, 4, 5, 7, 6, 8]);
});

test("pinned tabs are excluded from selection and group moves", async () => {
  const f = createTabListFixture();
  f.tabs[2].pinned = true;
  f.render();
  await f.click(2);
  await f.click(4, true);
  assert.equal(f.item(3).classList.contains("selected-tab"), false);
  f.drag(4);
  await f.run("moveTabsToIndexTabGroupEnd(getDraggedTabIds(4), 6)");
  assert.deepEqual(f.tabs.map((tab) => tab.id), [1, 3, 5, 6, 7, 2, 4, 8]);
});
