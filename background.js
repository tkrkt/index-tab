// デフォルトの色
const DEFAULT_COLOR = "#4285f4";
// 旧形式/過去実装の残骸（互換クリーンアップ用）
const INDEX_TAB_META_PREFIX = "indexTabMeta_";
const LEGACY_INDEX_TAB_COLOR_PREFIX = "tabColor_";
const LEGACY_INDEX_TAB_TITLE_PREFIX = "tabTitle_";
const LEGACY_INDEX_TAB_RECORD_PREFIX = "indexTab_";
const ADD_INDEX_TAB_MENU_ID = "add-index-tab";
const CUSTOM_CONTEXT_MENU_KEY = "customContextMenu";
const INDEX_TAB_SNAPSHOT_KEY = "indexTabSnapshot";

let snapshotTimer = null;
let snapshotOperations = Promise.resolve();
let restoringIndexTabs = false;
let snapshotWritesBlocked = false;

function isIndexTabUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const base = new URL(chrome.runtime.getURL("tabs.html"));
    return parsed.protocol === base.protocol && parsed.host === base.host &&
      parsed.pathname === base.pathname;
  } catch {
    return false;
  }
}

function queueSnapshotOperation(operation) {
  const result = snapshotOperations.then(operation);
  snapshotOperations = result.catch((error) => {
    console.error("Index Tab snapshot operation failed:", error);
  });
  return result;
}

async function saveIndexTabSnapshot({ finishRecovery = false } = {}) {
  if (restoringIndexTabs || snapshotWritesBlocked) return;
  const tabs = (await chrome.tabs.query({}))
    .filter((tab) => !tab.incognito)
    .sort((a, b) => a.windowId - b.windowId || a.index - b.index);
  const records = [];
  for (const tab of tabs) {
    const url = tab.pendingUrl || tab.url;
    if (!isIndexTabUrl(url) || typeof tab.id !== "number") continue;
    const sameWindow = tabs.filter((other) =>
      other.windowId === tab.windowId && other.pinned === tab.pinned &&
      !isIndexTabUrl(other.pendingUrl || other.url)
    );
    const left = sameWindow.filter((other) => other.index < tab.index).at(-1);
    const right = sameWindow.find((other) => other.index > tab.index);
    records.push({
      id: tab.id,
      windowId: tab.windowId,
      index: tab.index,
      url,
      pinned: tab.pinned,
      leftTabId: left?.id ?? null,
      rightTabId: right?.id ?? null,
    });
  }
  const previous = await chrome.storage.local.get(INDEX_TAB_SNAPSHOT_KEY);
  if (restoringIndexTabs || snapshotWritesBlocked) return;
  const snapshot = previous[INDEX_TAB_SNAPSHOT_KEY];
  if (snapshot?.recoveryPending && !finishRecovery) return;
  if (!snapshot?.recoveryPending && JSON.stringify(snapshot?.tabs) === JSON.stringify(records)) return;
  await chrome.storage.local.set({
    [INDEX_TAB_SNAPSHOT_KEY]: { savedAt: Date.now(), tabs: records },
  });
}

function scheduleIndexTabSnapshot() {
  if (restoringIndexTabs || snapshotWritesBlocked || snapshotTimer !== null) return;
  snapshotTimer = setTimeout(() => {
    snapshotTimer = null;
    queueSnapshotOperation(saveIndexTabSnapshot).catch(() => {});
  }, 100);
}

async function restoreIndexTabSnapshot() {
  const stored = await chrome.storage.local.get(INDEX_TAB_SNAPSHOT_KEY);
  const snapshot = stored[INDEX_TAB_SNAPSHOT_KEY];
  const records = snapshot?.tabs;
  if (!Array.isArray(records) || records.length === 0) return;
  if (!snapshot.recoveryPending) {
    await chrome.storage.local.set({
      [INDEX_TAB_SNAPSHOT_KEY]: { ...snapshot, recoveryPending: true },
    });
  }

  const allTabs = await chrome.tabs.query({});
  const matchedIds = new Set();
  const matches = new Map();
  for (const record of records) {
    const match = allTabs.find((tab) =>
      tab.id === record.id && tab.windowId === record.windowId &&
      isIndexTabUrl(tab.pendingUrl || tab.url)
    );
    if (match) {
      matchedIds.add(match.id);
      matches.set(record, match.id);
    }
  }
  for (const record of records) {
    if (matches.has(record)) continue;
    const match = allTabs.find((tab) =>
      !matchedIds.has(tab.id) && tab.windowId === record.windowId &&
      tab.pinned === record.pinned && (tab.pendingUrl || tab.url) === record.url
    );
    if (match) {
      matchedIds.add(match.id);
      matches.set(record, match.id);
    }
  }

  const previousByWindow = new Map();
  for (const record of records) {
    if (!isIndexTabUrl(record.url)) throw new Error("Invalid Index Tab snapshot URL");
    if (matches.has(record)) {
      previousByWindow.set(record.windowId, matches.get(record));
      continue;
    }
    const windowId = record.windowId;
    if (!allTabs.some((tab) => tab.windowId === windowId)) {
      const window = await chrome.windows.create({ url: record.url, focused: false });
      if (typeof window?.id !== "number") {
        throw new Error("Failed to create a window for restored Index Tab");
      }
      const created = window.tabs?.[0] ?? (await chrome.tabs.query({ windowId: window.id }))[0];
      if (!created || typeof created.id !== "number") {
        throw new Error("Failed to find the restored Index Tab in its new window");
      }
      if (record.pinned) await chrome.tabs.update(created.id, { pinned: true });
      for (const item of records) {
        if (item.windowId === windowId) item.windowId = window.id;
      }
      record.id = created.id;
      allTabs.push({ ...created, windowId: window.id });
      await chrome.storage.local.set({
        [INDEX_TAB_SNAPSHOT_KEY]: { ...snapshot, recoveryPending: true, tabs: records },
      });
      previousByWindow.set(window.id, created.id);
      continue;
    }
    const tabs = await chrome.tabs.query({ windowId });
    const right = tabs.find((tab) => tab.id === record.rightTabId);
    const left = tabs.find((tab) => tab.id === record.leftTabId);
    const previous = tabs.find((tab) => tab.id === previousByWindow.get(record.windowId));
    const index = right ? right.index :
      left || previous ? Math.max(left?.index ?? -1, previous?.index ?? -1) + 1 :
      record.index;
    const created = await chrome.tabs.create({
      windowId,
      index,
      url: record.url,
      pinned: record.pinned,
      active: false,
    });
    record.id = created.id;
    await chrome.storage.local.set({
      [INDEX_TAB_SNAPSHOT_KEY]: { ...snapshot, recoveryPending: true, tabs: records },
    });
    previousByWindow.set(record.windowId, created.id);
  }
}

chrome.tabs.onCreated.addListener(scheduleIndexTabSnapshot);
chrome.tabs.onRemoved.addListener(scheduleIndexTabSnapshot);
chrome.tabs.onMoved.addListener(scheduleIndexTabSnapshot);
chrome.tabs.onAttached.addListener(scheduleIndexTabSnapshot);
chrome.tabs.onDetached.addListener(scheduleIndexTabSnapshot);
chrome.tabs.onReplaced.addListener(scheduleIndexTabSnapshot);
chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
  if (changeInfo.url !== undefined || changeInfo.pinned !== undefined) {
    scheduleIndexTabSnapshot();
  }
});
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === "index-tab-url-updated" && isIndexTabUrl(sender.url)) {
    scheduleIndexTabSnapshot();
  }
});

async function cleanupLegacyIndexTabStorage(reason = "") {
  try {
    const all = await chrome.storage.local.get(null);
    const keysToRemove = Object.keys(all).filter((key) =>
      key.startsWith(LEGACY_INDEX_TAB_RECORD_PREFIX) ||
      key.startsWith(INDEX_TAB_META_PREFIX) ||
      key.startsWith(LEGACY_INDEX_TAB_COLOR_PREFIX) ||
      key.startsWith(LEGACY_INDEX_TAB_TITLE_PREFIX)
    );
    if (keysToRemove.length === 0) return;
    await chrome.storage.local.remove(keysToRemove);
    if (reason) {
      console.debug("IndexTab legacy storage cleaned:", reason, { removed: keysToRemove.length });
    }
  } catch (error) {
    console.warn("IndexTab legacy storage cleanup failed:", reason, error);
  }
}

function buildIndexTabUrl(_indexTabIdIgnored, { color = null, title = null } = {}) {
  const base = chrome.runtime.getURL("tabs.html");
  const u = new URL(base);
  if (typeof color === "string" && color) u.searchParams.set("c", color);
  if (typeof title === "string" && title) u.searchParams.set("t", title);
  return u.toString();
}

// 利用可能な色のリスト
const AVAILABLE_COLORS = [
  "#4285f4", // 青
  "#ea4335", // 赤
  "#34a853", // 緑
  "#fbbc04", // 黄
  "#9334e6", // 紫
  "#ff6d01", // オレンジ
  "#46bdc6", // シアン
  "#f439a0", // ピンク
  "#666666", // グレー
];

// 新しいIndex Tabの色を決定する関数
async function getNextIndexTabColor() {
  // 設定を取得
  const result = await chrome.storage.local.get("newIndexTabColor");
  const colorSetting = result.newIndexTabColor || "rotate";

  // 固定色が選択されている場合はそれを返す
  if (colorSetting !== "rotate") {
    return colorSetting;
  }

  // 順番に変える場合：最後に使用した色から次の色を決定
  try {
    // 最後に使用した色を取得
    const lastColorResult = await chrome.storage.local.get(
      "lastUsedIndexTabColor"
    );
    const lastColor =
      lastColorResult.lastUsedIndexTabColor ||
      AVAILABLE_COLORS[AVAILABLE_COLORS.length - 1];

    // 次の色を決定
    const currentIndex = AVAILABLE_COLORS.indexOf(lastColor);
    const nextIndex = (currentIndex + 1) % AVAILABLE_COLORS.length;
    const nextColor = AVAILABLE_COLORS[nextIndex];

    // 次の色を保存
    await chrome.storage.local.set({ lastUsedIndexTabColor: nextColor });

    return nextColor;
  } catch (error) {
    console.error("Error getting next color:", error);
    return DEFAULT_COLOR;
  }
}

async function queryAllTabsForContext() {
  // currentWindow が空になる実装があるため lastFocusedWindow にフォールバック
  const currentWindowTabs = await chrome.tabs.query({ currentWindow: true });
  if (currentWindowTabs && currentWindowTabs.length > 0) {
    return currentWindowTabs;
  }
  return await chrome.tabs.query({ lastFocusedWindow: true });
}

async function queryActiveTabForContext() {
  const [currentWindowActive] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });
  if (currentWindowActive) return currentWindowActive;

  const [lastFocusedActive] = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true,
  });
  return lastFocusedActive || null;
}

// Index Tabを作成する共通関数
async function createIndexTab() {
  const currentTab = await queryActiveTabForContext();
  if (currentTab) {
    const newColor = await getNextIndexTabColor();
    const newTitle = "Index Tab";

    await chrome.tabs.create({
      url: buildIndexTabUrl(null, { color: newColor, title: newTitle }),
      index: currentTab.index,
    });
  }
}

// 左のIndex Tabに移動する関数
async function goToLeftIndexTab() {
  const currentTab = await queryActiveTabForContext();
  if (!currentTab) return;

  // 現在のウィンドウの全タブを取得
  const allTabs = await queryAllTabsForContext();
  const indexTabUrl = chrome.runtime.getURL("tabs.html");

  // 現在のタブより左にあるIndex Tabを探す
  const leftIndexTabs = allTabs.filter(tab =>
    tab.index < currentTab.index && tab.url && tab.url.startsWith(indexTabUrl)
  );

  // 左にあるIndex Tabの中で最も右側（indexが最大）のものをアクティブにする
  if (leftIndexTabs.length > 0) {
    const targetTab = leftIndexTabs[leftIndexTabs.length - 1];
    await chrome.tabs.update(targetTab.id, { active: true });
  }
}

// 右のIndex Tabに移動する関数
async function goToRightIndexTab() {
  const currentTab = await queryActiveTabForContext();
  if (!currentTab) return;

  // 現在のウィンドウの全タブを取得
  const allTabs = await queryAllTabsForContext();
  const indexTabUrl = chrome.runtime.getURL("tabs.html");

  // 現在のタブより右にあるIndex Tabを探す
  const rightIndexTabs = allTabs.filter(tab =>
    tab.index > currentTab.index && tab.url && tab.url.startsWith(indexTabUrl)
  );

  // 右にあるIndex Tabの中で最も左側（indexが最小）のものをアクティブにする
  if (rightIndexTabs.length > 0) {
    const targetTab = rightIndexTabs[0];
    await chrome.tabs.update(targetTab.id, { active: true });
  }
}

// 設定に基づいてパネルの動作を更新
async function updatePanelBehavior() {
  const result = await chrome.storage.local.get('iconClickAction');
  const action = result.iconClickAction || 'openSidePanel';

  // sidePanel API は未対応ブラウザがある（Vivaldi等）ためガード
  if (!chrome.sidePanel || !chrome.sidePanel.setPanelBehavior) {
    return;
  }

  try {
    if (action === 'openSidePanel') {
      // サイドパネルを開く動作に設定
      await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    } else {
      // 通常の動作（onClickedリスナーが呼ばれる）
      await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
    }
  } catch (error) {
    console.error('Failed to set panel behavior:', error);
  }
}

async function updateContextMenu() {
  if (!chrome.contextMenus.ContextType.TAB) return;

  try {
    const result = await chrome.storage.local.get(CUSTOM_CONTEXT_MENU_KEY);
    await chrome.contextMenus.removeAll();
    if (result[CUSTOM_CONTEXT_MENU_KEY] === "disabled") return;

    chrome.contextMenus.create({
      id: ADD_INDEX_TAB_MENU_ID,
      title: chrome.i18n.getMessage("contextMenuAddIndexTab") || "Add Index Tab",
      contexts: ["tab"],
    }, () => {
      if (chrome.runtime.lastError) {
        console.error("Failed to create Index Tab context menu:", chrome.runtime.lastError);
      }
    });
  } catch (error) {
    console.error("Failed to update Index Tab context menu:", error);
  }
}

// 拡張機能アイコンがクリックされたときの処理
chrome.action.onClicked.addListener(async (tab) => {
  // サイドパネルを開く設定の場合はsetPanelBehaviorで処理されるため、
  // ここではタブ作成の場合のみ実行される
  const baseTab = tab || (await queryActiveTabForContext());
  const index = baseTab && typeof baseTab.index === 'number' ? baseTab.index : 0;

  const newColor = await getNextIndexTabColor();
  const newTitle = "Index Tab";

  await chrome.tabs.create({
    url: buildIndexTabUrl(null, { color: newColor, title: newTitle }),
    index,
  });
});

// ストレージの変更を監視して設定が変わったらパネルの動作を更新
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  if (changes.iconClickAction) {
    updatePanelBehavior();
  }
  if (changes[CUSTOM_CONTEXT_MENU_KEY]) updateContextMenu();
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== ADD_INDEX_TAB_MENU_ID) return;
  if (!tab || typeof tab.id !== "number") {
    console.error("Cannot add Index Tab: target tab is unavailable");
    return;
  }

  try {
    const newColor = await getNextIndexTabColor();
    const targetTab = await chrome.tabs.get(tab.id);
    await chrome.tabs.create({
      url: buildIndexTabUrl(null, { color: newColor, title: "Index Tab" }),
      windowId: targetTab.windowId,
      index: targetTab.index,
      pinned: targetTab.pinned,
    });
  } catch (error) {
    console.error("Failed to add Index Tab from context menu:", error);
  }
});

// 拡張機能インストール/起動時に設定を読み込んで適用
chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === "update") {
    restoringIndexTabs = true;
    if (snapshotTimer !== null) {
      clearTimeout(snapshotTimer);
      snapshotTimer = null;
    }
    try {
      await queueSnapshotOperation(restoreIndexTabSnapshot);
    } catch {
      snapshotWritesBlocked = true;
    } finally {
      restoringIndexTabs = false;
    }
  }
  if (!snapshotWritesBlocked) {
    await queueSnapshotOperation(() =>
      saveIndexTabSnapshot({ finishRecovery: details.reason === "update" })
    ).catch(() => {});
  }
  await updateContextMenu();
  updatePanelBehavior();
  cleanupLegacyIndexTabStorage("runtime.onInstalled");
});

chrome.runtime.onStartup.addListener(() => {
  updateContextMenu();
  updatePanelBehavior();
  cleanupLegacyIndexTabStorage("runtime.onStartup");
  scheduleIndexTabSnapshot();
});

// ショートカットキーが押されたときの処理
chrome.commands.onCommand.addListener(async (command) => {
  if (command === "create-index-tab") {
    await createIndexTab();
  } else if (command === "go-to-left-index-tab") {
    await goToLeftIndexTab();
  } else if (command === "go-to-right-index-tab") {
    await goToRightIndexTab();
  }

  // URL-only のため、IndexTab永続データのGCは不要
});
