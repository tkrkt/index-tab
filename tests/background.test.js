const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const script = fs.readFileSync(path.join(__dirname, "..", "background.js"), "utf8");

function loadBackground({ tabContext = true, targetTab = null, tabs = [], stored = {} } = {}) {
  const listeners = {};
  const menus = [];
  const createdTabs = [];
  const createdWindows = [];
  const errors = [];
  const timers = new Map();
  let nextTimer = 1;
  let nextTabId = Math.max(99, ...tabs.map((tab) => tab.id)) + 1;
  let nextWindowId = Math.max(99, ...tabs.map((tab) => tab.windowId)) + 1;
  const event = (name) => ({
    addListener(listener) { listeners[name] = listener; },
  });
  const chrome = {
    action: { onClicked: event("action") },
    commands: { onCommand: event("command") },
    contextMenus: {
      ContextType: tabContext ? { TAB: "tab" } : {},
      onClicked: event("menuClick"),
      async removeAll() { menus.length = 0; },
      create(menu, callback) { menus.push(menu); callback(); },
    },
    i18n: { getMessage() { return "Add Index Tab"; } },
    runtime: {
      getURL: (file) => `chrome-extension://test/${file}`,
      onInstalled: event("installed"),
      onStartup: event("startup"),
      onMessage: event("message"),
    },
    storage: {
      local: {
        async get(key) {
          if (key === null) return { ...stored };
          return { [key]: stored[key] };
        },
        async set(values) { Object.assign(stored, values); },
        async remove(keys) { keys.forEach((key) => delete stored[key]); },
      },
      onChanged: event("storage"),
    },
    tabs: {
      onCreated: event("created"),
      onRemoved: event("removed"),
      onMoved: event("moved"),
      onAttached: event("attached"),
      onDetached: event("detached"),
      onReplaced: event("replaced"),
      onUpdated: event("updated"),
      async query(query) {
        return tabs.filter((tab) => query.windowId === undefined || tab.windowId === query.windowId);
      },
      async get(id) {
        assert.equal(id, targetTab.id);
        return targetTab;
      },
      async create(properties) {
        createdTabs.push(properties);
        const windowId = properties.windowId ?? targetTab?.windowId ?? 1;
        const index = properties.index ?? tabs.filter((tab) => tab.windowId === windowId).length;
        for (const tab of tabs) {
          if (tab.windowId === windowId && tab.index >= index) tab.index++;
        }
        const created = {
          ...properties,
          id: nextTabId++,
          windowId,
          index,
          pinned: properties.pinned ?? false,
        };
        tabs.push(created);
        return created;
      },
      async update(id, properties) {
        Object.assign(tabs.find((tab) => tab.id === id), properties);
      },
    },
    windows: {
      async create(properties) {
        const id = nextWindowId++;
        const tab = { id: nextTabId++, windowId: id, index: 0, url: properties.url, pinned: false };
        tabs.push(tab);
        createdWindows.push(properties);
        return { id, tabs: [tab] };
      },
    },
  };
  const context = vm.createContext({
    chrome,
    URL,
    setTimeout(callback) { const id = nextTimer++; timers.set(id, callback); return id; },
    clearTimeout(id) { timers.delete(id); },
    console: { ...console, error: (...args) => errors.push(args) },
  });
  vm.runInContext(script, context);
  return {
    listeners, menus, createdTabs, createdWindows, errors, chrome, stored, tabs,
    run(source) { return vm.runInContext(source, context); },
    async flushTimers() {
      for (const [id, callback] of timers) {
        timers.delete(id);
        callback();
      }
      await vm.runInContext("snapshotOperations", context);
    },
  };
}

test("registers the localized tab context menu on install and browser update", async () => {
  const { listeners, menus } = loadBackground();
  await listeners.installed({ reason: "install" });
  await listeners.installed({ reason: "chrome_update" });

  assert.equal(menus.length, 1);
  assert.equal(menus[0].id, "add-index-tab");
  assert.equal(menus[0].title, "Add Index Tab");
  assert.deepEqual(Array.from(menus[0].contexts), ["tab"]);
});

test("does not register the menu when the tab context is unsupported", async () => {
  const { listeners, menus } = loadBackground({ tabContext: false });
  await listeners.installed({ reason: "install" });
  assert.equal(menus.length, 0);
});

test("updates the browser tab context menu when the custom menu setting changes", async () => {
  const fixture = loadBackground({ stored: { customContextMenu: "disabled" } });
  await fixture.listeners.installed({ reason: "install" });
  assert.equal(fixture.menus.length, 0);

  fixture.stored.customContextMenu = "enabled";
  fixture.listeners.storage({ customContextMenu: { newValue: "enabled" } }, "local");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(fixture.menus.length, 1);
  assert.equal(fixture.menus[0].id, "add-index-tab");

  fixture.stored.customContextMenu = "disabled";
  fixture.listeners.storage({ customContextMenu: { newValue: "disabled" } }, "local");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(fixture.menus.length, 0);
});

for (const pinned of [false, true]) {
  test(`inserts before the right-clicked ${pinned ? "pinned" : "unpinned"} tab in its window`, async () => {
    const targetTab = { id: 21, windowId: 7, index: 3, pinned };
    const { listeners, createdTabs } = loadBackground({ targetTab });

    await listeners.menuClick({ menuItemId: "add-index-tab" }, { id: 21 });

    assert.equal(createdTabs.length, 1);
    const created = createdTabs[0];
    assert.equal(created.windowId, 7);
    assert.equal(created.index, 3);
    assert.equal(created.pinned, pinned);
    const url = new URL(created.url);
    assert.equal(url.protocol, "chrome-extension:");
    assert.equal(url.host, "test");
    assert.equal(url.pathname, "/tabs.html");
    assert.equal(url.searchParams.get("c"), "#4285f4");
    assert.equal(url.searchParams.get("t"), "Index Tab");
  });
}

test("ignores other menu items and reports an unavailable target", async () => {
  const { listeners, createdTabs, errors } = loadBackground();
  await listeners.menuClick({ menuItemId: "other" });
  await listeners.menuClick({ menuItemId: "add-index-tab" });
  assert.equal(createdTabs.length, 0);
  assert.equal(errors.length, 1);
});

test("reports failures when the target tab is no longer available", async () => {
  const { listeners, createdTabs, errors, chrome } = loadBackground();
  chrome.tabs.get = async () => { throw new Error("Tab closed"); };
  await listeners.menuClick({ menuItemId: "add-index-tab" }, { id: 21 });
  assert.equal(createdTabs.length, 0);
  assert.match(errors[0][0], /Failed to add Index Tab/);
});

const indexUrl = (title) => `chrome-extension://test/tabs.html?t=${title}`;
const tab = (id, index, url, extra = {}) => ({
  id, index, url, windowId: 7, pinned: false, ...extra,
});

test("saves changes, including closing the last Index Tab, without saving incognito tabs", async () => {
  const tabs = [
    tab(1, 0, indexUrl("First")),
    tab(2, 1, "https://example.com/"),
    tab(3, 0, indexUrl("Private"), { windowId: 8, incognito: true }),
  ];
  const fixture = loadBackground({ tabs });
  fixture.listeners.created(tabs[0]);
  fixture.listeners.moved(1, { windowId: 7 });
  await fixture.flushTimers();
  assert.equal(fixture.stored.indexTabSnapshot.tabs.length, 1);
  assert.equal(fixture.stored.indexTabSnapshot.tabs[0].rightTabId, 2);

  tabs.splice(0, 1);
  fixture.listeners.removed(1, { windowId: 7 });
  await fixture.flushTimers();
  assert.equal(fixture.stored.indexTabSnapshot.tabs.length, 0);
  await fixture.listeners.installed({ reason: "update" });
  assert.equal(fixture.createdTabs.length, 0);
});

test("restores missing Index Tabs in order, preserves existing tabs, and does not activate them", async () => {
  const tabs = [
    tab(1, 0, indexUrl("First")),
    tab(2, 1, indexUrl("Second")),
    tab(3, 2, "https://example.com/"),
    tab(4, 3, indexUrl("Existing")),
    tab(5, 0, indexUrl("Pinned"), { windowId: 8, pinned: true }),
    tab(6, 1, "https://example.org/", { windowId: 8, pinned: true }),
  ];
  const fixture = loadBackground({ tabs });
  await fixture.run("queueSnapshotOperation(saveIndexTabSnapshot)");
  tabs.splice(0, 2);
  tabs.splice(tabs.findIndex((item) => item.id === 5), 1);
  tabs.find((item) => item.id === 3).index = 0;
  tabs.find((item) => item.id === 4).index = 1;
  tabs.find((item) => item.id === 6).index = 0;

  await fixture.listeners.installed({ reason: "update" });

  assert.deepEqual(fixture.createdTabs.map((item) => item.url), [
    indexUrl("First"), indexUrl("Second"), indexUrl("Pinned"),
  ]);
  assert.ok(fixture.createdTabs.every((item) => item.active === false));
  assert.equal(fixture.createdTabs[2].pinned, true);
  const window7 = tabs.filter((item) => item.windowId === 7).sort((a, b) => a.index - b.index);
  assert.deepEqual(window7.map((item) => item.url), [
    indexUrl("First"), indexUrl("Second"), "https://example.com/", indexUrl("Existing"),
  ]);
  assert.equal(fixture.stored.indexTabSnapshot.tabs.length, 4);
});

test("matches surviving identical Index Tabs by URL when IDs changed", async () => {
  const tabs = [tab(1, 0, indexUrl("Same")), tab(2, 1, indexUrl("Same"))];
  const fixture = loadBackground({ tabs });
  await fixture.run("queueSnapshotOperation(saveIndexTabSnapshot)");
  tabs.splice(0, 2, tab(30, 0, indexUrl("Same")));
  await fixture.listeners.installed({ reason: "update" });
  assert.equal(fixture.createdTabs.length, 1);
  assert.equal(tabs.length, 2);
});

test("recreates a window containing only an Index Tab", async () => {
  const tabs = [tab(1, 0, indexUrl("Only"), { pinned: true })];
  const fixture = loadBackground({ tabs });
  await fixture.run("queueSnapshotOperation(saveIndexTabSnapshot)");
  tabs.splice(0);
  await fixture.listeners.installed({ reason: "update" });
  assert.equal(fixture.createdWindows.length, 1);
  assert.equal(tabs[0].url, indexUrl("Only"));
  assert.equal(tabs[0].pinned, true);
});

test("does not restore on Chrome update and responds to Index Tab URL changes", async () => {
  const tabs = [tab(1, 0, indexUrl("Before"))];
  const fixture = loadBackground({ tabs });
  await fixture.run("queueSnapshotOperation(saveIndexTabSnapshot)");
  tabs[0].url = indexUrl("After");
  fixture.listeners.message({ type: "index-tab-url-updated" }, { url: indexUrl("After") });
  await fixture.flushTimers();
  assert.equal(fixture.stored.indexTabSnapshot.tabs[0].url, indexUrl("After"));

  tabs.splice(0);
  await fixture.listeners.installed({ reason: "chrome_update" });
  assert.equal(fixture.createdTabs.length, 0);
  assert.equal(fixture.createdWindows.length, 0);
});

test("keeps the previous snapshot when recovery fails", async () => {
  const tabs = [tab(1, 0, indexUrl("Restore")), tab(2, 1, "https://example.com/")];
  const fixture = loadBackground({ tabs });
  await fixture.run("queueSnapshotOperation(saveIndexTabSnapshot)");
  tabs.splice(0, 1);
  fixture.chrome.tabs.create = async () => { throw new Error("Cannot create tab"); };
  await fixture.listeners.installed({ reason: "update" });
  fixture.listeners.removed(1, { windowId: 7 });
  await fixture.flushTimers();
  assert.equal(fixture.stored.indexTabSnapshot.tabs.length, 1);
  assert.equal(fixture.stored.indexTabSnapshot.recoveryPending, true);
  assert.match(fixture.errors[0][0], /snapshot operation failed/);

  const restarted = loadBackground({ tabs, stored: fixture.stored });
  restarted.listeners.moved(2, { windowId: 7 });
  await restarted.flushTimers();
  assert.equal(restarted.stored.indexTabSnapshot.tabs.length, 1);
  await restarted.listeners.installed({ reason: "update" });
  assert.equal(restarted.createdTabs.length, 1);
  assert.equal(restarted.stored.indexTabSnapshot.recoveryPending, undefined);
});

test("resumes a partially restored window without creating it twice", async () => {
  const tabs = [tab(1, 0, indexUrl("First")), tab(2, 1, indexUrl("Second"))];
  const fixture = loadBackground({ tabs });
  await fixture.run("queueSnapshotOperation(saveIndexTabSnapshot)");
  tabs.splice(0);
  fixture.chrome.tabs.create = async () => { throw new Error("Cannot create second tab"); };
  await fixture.listeners.installed({ reason: "update" });
  assert.equal(fixture.createdWindows.length, 1);
  assert.equal(tabs.length, 1);

  const restarted = loadBackground({ tabs, stored: fixture.stored });
  await restarted.listeners.installed({ reason: "update" });
  assert.equal(restarted.createdWindows.length, 0);
  assert.equal(restarted.createdTabs.length, 1);
  assert.equal(tabs.length, 2);
  assert.deepEqual(tabs.sort((a, b) => a.index - b.index).map((item) => item.url), [
    indexUrl("First"), indexUrl("Second"),
  ]);
});
