// 現在のタブを取得する関数（サイドパネル対応）
// サイドパネル: 現在アクティブなタブ
// Index Tabページ: 自分自身

let cachedIsSidePanelContext = null;
let boundWindowIdForSidePanel = null;

const TAB_LIST_WHEEL_BEHAVIOR_KEY = "tabListWheelBehavior";
const TAB_LIST_WHEEL_BEHAVIOR_DEFAULT = "switchTabs"; // 新機能のデフォルト
let tabListWheelBehavior = TAB_LIST_WHEEL_BEHAVIOR_DEFAULT;
const CUSTOM_CONTEXT_MENU_KEY = "customContextMenu";
let customContextMenu = "enabled";
const THEME_KEY = "theme";
const THEME_DEFAULT = "system";
let themeSetting = THEME_DEFAULT;

function getResolvedTheme(setting = themeSetting) {
  if (setting === "light" || setting === "dark") return setting;
  if (typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "light";
}

function applyTheme(setting = themeSetting) {
  themeSetting = ["light", "dark", "system"].includes(setting) ? setting : THEME_DEFAULT;
  if (document.documentElement) {
    document.documentElement.dataset.theme = getResolvedTheme(themeSetting);
    document.documentElement.style.colorScheme = getResolvedTheme(themeSetting);
  }
}

async function loadThemeSetting() {
  try {
    const result = await chrome.storage.local.get(THEME_KEY);
    applyTheme(result[THEME_KEY] || THEME_DEFAULT);
  } catch {
    applyTheme(THEME_DEFAULT);
  }
}

async function loadTabListWheelBehaviorSetting() {
  try {
    const result = await chrome.storage.local.get(TAB_LIST_WHEEL_BEHAVIOR_KEY);
    const value = result[TAB_LIST_WHEEL_BEHAVIOR_KEY];
    tabListWheelBehavior = value || TAB_LIST_WHEEL_BEHAVIOR_DEFAULT;
  } catch {
    tabListWheelBehavior = TAB_LIST_WHEEL_BEHAVIOR_DEFAULT;
  }
}

async function getIsSidePanelContextCached() {
  if (cachedIsSidePanelContext !== null) return cachedIsSidePanelContext;
  cachedIsSidePanelContext = await isSidePanelContext();
  return cachedIsSidePanelContext;
}

async function queryActiveTabForContextUnbound() {
  // サイドパネルでは currentWindow が空になる可能性があるためフォールバック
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

async function ensureBoundWindowIdForSidePanel() {
  if (typeof boundWindowIdForSidePanel === "number") return boundWindowIdForSidePanel;

  // まずはこの実行コンテキスト（サイドパネル/タブ）が属するウィンドウIDを取得
  try {
    const win = await chrome.windows.getCurrent();
    if (
      win &&
      typeof win.id === "number" &&
      win.id !== chrome.windows.WINDOW_ID_NONE
    ) {
      boundWindowIdForSidePanel = win.id;
      return boundWindowIdForSidePanel;
    }
  } catch {
    // ignore
  }

  // 一部ブラウザで getCurrent が期待通り動かない場合のフォールバック
  try {
    const activeTab = await queryActiveTabForContextUnbound();
    if (activeTab && typeof activeTab.windowId === "number") {
      boundWindowIdForSidePanel = activeTab.windowId;
      return boundWindowIdForSidePanel;
    }
  } catch {
    // ignore
  }

  return null;
}

async function shouldHandleEventForWindow(eventWindowId) {
  if (!(await getIsSidePanelContextCached())) return true;
  const boundWindowId = await ensureBoundWindowIdForSidePanel();
  if (typeof boundWindowId !== "number") return true;
  return eventWindowId === boundWindowId;
}

async function queryAllTabsForContext() {
  // Index Tabページ（通常タブ）では currentWindow が期待通り動く
  const currentTab = await chrome.tabs.getCurrent();
  if (currentTab) {
    return await chrome.tabs.query({ currentWindow: true });
  }

  // サイドパネルでは lastFocusedWindow が別ウィンドウ操作で変わるため、
  // サイドパネル起動時の windowId に固定して取得する。
  const boundWindowId = await ensureBoundWindowIdForSidePanel();
  if (typeof boundWindowId === "number") {
    const tabsInBoundWindow = await chrome.tabs.query({ windowId: boundWindowId });
    if (tabsInBoundWindow && tabsInBoundWindow.length > 0) {
      return tabsInBoundWindow;
    }
  }

  // サイドパネルではブラウザ実装によって currentWindow が空になることがあるため、
  // lastFocusedWindow へフォールバックする（Vivaldi等）
  const currentWindowTabs = await chrome.tabs.query({ currentWindow: true });
  if (currentWindowTabs && currentWindowTabs.length > 0) {
    return currentWindowTabs;
  }

  return await chrome.tabs.query({ lastFocusedWindow: true });
}

async function queryActiveTabForContext() {
  const currentTab = await chrome.tabs.getCurrent();
  if (currentTab) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab || null;
  }

  const boundWindowId = await ensureBoundWindowIdForSidePanel();
  if (typeof boundWindowId === "number") {
    const [tabInBoundWindow] = await chrome.tabs.query({
      active: true,
      windowId: boundWindowId,
    });
    if (tabInBoundWindow) return tabInBoundWindow;
  }

  // サイドパネル: currentWindow が空になる可能性があるためフォールバック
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

async function getCurrentTab() {
  // まずgetCurrent()を試す
  const currentTab = await chrome.tabs.getCurrent();

  if (currentTab) {
    // Index Tabページの場合
    return currentTab;
  } else {
    // サイドパネルの場合（getCurrent()がnullを返す）
    return await queryActiveTabForContext();
  }
}

// 現在のIndex Tabページを取得する関数（サイドパネル対応）
// サイドパネル: アクティブなタブより左側の最も近いIndex Tab
// Index Tabページ: 自分自身
async function getCurrentIndexTab() {
  // まずgetCurrent()を試す
  const currentTab = await chrome.tabs.getCurrent();

  if (currentTab) {
    // Index Tabページの場合は自分自身を返す
    return currentTab;
  } else {
    // サイドパネルの場合：アクティブなタブより左側の最も近いIndex Tabを探す
    const activeTab = await queryActiveTabForContext();
    if (!activeTab) return null;

    const allTabs = await queryAllTabsForContext();

    // アクティブなタブ自身、またはそれより左側のIndex Tabを探す
    let leftIndexTab = null;
    for (let i = activeTab.index; i >= 0; i--) {
      const tab = allTabs[i];
      if (tab.url && tab.url.startsWith(chrome.runtime.getURL("tabs.html"))) {
        leftIndexTab = tab;
        break;
      }
    }

    return leftIndexTab;
  }
}

// サイドパネルかどうかを判定する（サイドパネルでは tabs.getCurrent() が null を返す）
async function isSidePanelContext() {
  const currentTab = await chrome.tabs.getCurrent();
  return !currentTab;
}

// i18n対応: HTMLの要素を翻訳する関数
function initI18n() {
  // data-i18n属性を持つ要素のテキストコンテンツを翻訳
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const key = element.getAttribute("data-i18n");
    const message = chrome.i18n.getMessage(key);
    if (message) {
      element.textContent = message;
    }
  });

  // data-i18n-title属性を持つ要素のtitle属性を翻訳
  document.querySelectorAll("[data-i18n-title]").forEach((element) => {
    const key = element.getAttribute("data-i18n-title");
    const message = chrome.i18n.getMessage(key);
    if (message) {
      element.title = message;
    }
  });

  // data-i18n-placeholder属性を持つ要素のplaceholder属性を翻訳
  document.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
    const key = element.getAttribute("data-i18n-placeholder");
    const message = chrome.i18n.getMessage(key);
    if (message) {
      element.placeholder = message;
    }
  });

  document.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
    const message = chrome.i18n.getMessage(element.getAttribute("data-i18n-aria-label"));
    if (message) element.setAttribute("aria-label", message);
  });

  // ページタイトルを翻訳
  const pageTitle = chrome.i18n.getMessage("pageTitle");
  if (pageTitle) {
    document.title = pageTitle;
  }

  // HTMLのlang属性を設定
  const uiLanguage = chrome.i18n.getUILanguage();
  document.documentElement.lang = uiLanguage.startsWith("ja") ? "ja" : "en";
}

// デフォルトの色
const DEFAULT_COLOR = "#4285f4";

// URL埋め込み（試験）
// - c: color (e.g. #4285f4)
// - t: title (string)
function getIndexTabColorFromUrl(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    const c = u.searchParams.get("c");
    if (!c) return null;
    // 簡易バリデーション（#RGB/#RRGGBBのみ許可）
    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c)) return c;
    return null;
  } catch {
    return null;
  }
}

function getIndexTabTitleFromUrl(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    const t = u.searchParams.get("t");
    if (!t) return null;
    return t;
  } catch {
    return null;
  }
}

function buildIndexTabUrl(_indexTabIdIgnored, { color = null, title = null } = {}) {
  const base = chrome.runtime.getURL("tabs.html");
  const u = new URL(base);
  if (typeof color === "string" && color) u.searchParams.set("c", color);
  if (typeof title === "string" && title) u.searchParams.set("t", title);
  return u.toString();
}

function replaceIndexTabUrlParamsInPlace(patch) {
  try {
    const u = new URL(window.location.href);
    if (!u.pathname.endsWith("/tabs.html")) return;

    if (patch && typeof patch === "object") {
      if (typeof patch.c === "string") {
        if (patch.c) u.searchParams.set("c", patch.c);
        else u.searchParams.delete("c");
      }
      if (typeof patch.t === "string") {
        if (patch.t) u.searchParams.set("t", patch.t);
        else u.searchParams.delete("t");
      }
    }

    // replaceStateでリロードせずURLを更新
    history.replaceState(null, "", u.toString());
    chrome.runtime.sendMessage({ type: "index-tab-url-updated" }).catch((error) => {
      console.error("Failed to schedule Index Tab snapshot:", error);
    });
  } catch {
    // ignore
  }
}

async function updateCurrentIndexTabUrlParams(patch) {
  try {
    const indexTab = await getCurrentIndexTab();
    if (!indexTab || typeof indexTab.id !== "number" || !indexTab.url) return;
    if (!indexTab.url.startsWith(chrome.runtime.getURL("tabs.html"))) return;

    const u = new URL(indexTab.url);
    const before = u.toString();

    if (patch && typeof patch === "object") {
      if (typeof patch.c === "string") {
        if (patch.c) u.searchParams.set("c", patch.c);
        else u.searchParams.delete("c");
      }
      if (typeof patch.t === "string") {
        if (patch.t) u.searchParams.set("t", patch.t);
        else u.searchParams.delete("t");
      }
    }

    const after = u.toString();
    if (after === before) return;

    // NOTE: tabs.update(url) は Index Tabページをリロードさせる。
    // サイドパネルでもURLへ反映したい要件のため実行するが、無駄なリロードを避けるため差分がある時のみ更新する。
    await chrome.tabs.update(indexTab.id, { url: after });
  } catch {
    // ignore
  }
}

function getDefaultIndexTabTitle() {
  return chrome.i18n.getMessage("defaultTabTitle") || "Index Tab";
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

// ファビコンを設定する関数
function setFavicon(color) {
  const svg = `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <rect x="2" y="2" width="96" height="96" rx="18" fill="${encodeURIComponent(
    color
  )}"/>
    <line x1="23" y1="15" x2="23" y2="85" stroke="white" stroke-width="11" stroke-linecap="round"/>
    <path d="M 38 50 L 75 50 M 75 50 L 63 36 M 75 50 L 63 64" stroke="white" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  </svg>`;
  let link = document.querySelector('link[rel="icon"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    link.type = "image/svg+xml";
    document.head.appendChild(link);
  }
  link.href = svg;
}

// 背景色を設定する関数
function setBackgroundColor(color) {
  // 16進数カラーをRGBに変換
  let hex = color.replace("#", "");
  if (hex.length === 3) {
    hex = [...hex].map((digit) => digit + digit).join("");
  }
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);

  if (document.documentElement) {
    document.documentElement.style.setProperty("--index-tab-accent-rgb", `${r} ${g} ${b}`);
  }
  if (document.body?.style) {
    document.body.style.backgroundColor = "";
  }
}

// 色を保存する関数
async function saveColor(color) {
  // URLにも反映
  try {
    const currentTab = await chrome.tabs.getCurrent();
    if (currentTab && typeof currentTab.id === "number") {
      replaceIndexTabUrlParamsInPlace({ c: color });
    } else {
      // サイドパネル: 対応するIndex TabタブのURLを更新
      await updateCurrentIndexTabUrlParams({ c: color });
    }
  } catch {
    // ignore
  }
}

// 色を読み込む関数
async function loadColor() {
  // URL埋め込みがあれば優先（URLのみで状態管理）
  try {
    const currentTab = await chrome.tabs.getCurrent();
    const refUrl = currentTab && currentTab.url ? currentTab.url : (await getCurrentIndexTab())?.url;
    const c = getIndexTabColorFromUrl(refUrl || window.location.href);
    if (c) return c;
  } catch {
    // ignore
  }

  return DEFAULT_COLOR;
}

// 色のUIを更新する共通関数
function updateColorUI(color) {
  // ファビコンを変更
  setFavicon(color);

  // 背景色を変更
  setBackgroundColor(color);

  // ドロップダウンのカラーピッカーのアクティブ状態を更新
  const colorButtonsDropdown = document.querySelectorAll(
    ".color-button-dropdown"
  );
  colorButtonsDropdown.forEach((btn) => {
    if (btn.dataset.color === color) {
      btn.classList.add("active");
    } else {
      btn.classList.remove("active");
    }
  });

  // ドロップダウンのインジケーターを更新
  const colorIndicator = document.getElementById("colorIndicator");
  if (colorIndicator) {
    colorIndicator.style.backgroundColor = color;
  }
}

let lastAppliedIndexTabColor = null;

function applyColorUIIfChanged(color) {
  if (!color || color === lastAppliedIndexTabColor) return;
  updateColorUI(color);
  lastAppliedIndexTabColor = color;
}

// カラーピッカードロップダウンのセットアップ
let colorPickerDropdownInitialized = false;

function setupColorPickerDropdown() {
  const dropdownButton = document.getElementById("colorPickerDropdownButton");
  const dropdownMenu = document.getElementById("colorPickerDropdownMenu");
  const colorIndicator = document.getElementById("colorIndicator");
  if (!dropdownButton || !dropdownMenu || !colorIndicator) return;

  // 初期色を読み込んで表示
  loadColor().then((savedColor) => {
    applyColorUIIfChanged(savedColor);
  });

  // イベントリスナーは一度だけ登録
  if (colorPickerDropdownInitialized) return;
  colorPickerDropdownInitialized = true;

  // ドロップダウンボタンのクリック
  dropdownButton.addEventListener("click", (e) => {
    e.stopPropagation();
    const menu = document.getElementById("colorPickerDropdownMenu");
    const button = document.getElementById("colorPickerDropdownButton");
    if (!menu || !button) return;

    const isOpen = menu.classList.contains("show");
    if (isOpen) {
      menu.classList.remove("show");
      button.classList.remove("active");
    } else {
      menu.classList.add("show");
      button.classList.add("active");
    }
  });

  // 色ボタンのクリック（イベント委譲を使用）
  dropdownMenu.addEventListener("click", async (e) => {
    const button = e.target.closest(".color-button-dropdown");
    if (!button) return;

    e.stopPropagation();
    const color = button.dataset.color;

    // UIを更新
    applyColorUIIfChanged(color);

    // 色を保存
    await saveColor(color);

    // メニューを閉じる
    const menu = document.getElementById("colorPickerDropdownMenu");
    const dropdownBtn = document.getElementById("colorPickerDropdownButton");
    if (menu) menu.classList.remove("show");
    if (dropdownBtn) dropdownBtn.classList.remove("active");
  });

  // 外側をクリックしたらメニューを閉じる
  document.addEventListener("click", () => {
    const menu = document.getElementById("colorPickerDropdownMenu");
    const button = document.getElementById("colorPickerDropdownButton");
    if (menu && menu.classList.contains("show")) {
      menu.classList.remove("show");
      if (button) button.classList.remove("active");
    }
  });
}

// タイトルを保存する関数
async function saveTitle(title) {
  // URLにも反映
  try {
    const currentTab = await chrome.tabs.getCurrent();
    if (currentTab && typeof currentTab.id === "number") {
      replaceIndexTabUrlParamsInPlace({ t: title });
    } else {
      // サイドパネル: 対応するIndex TabタブのURLを更新
      await updateCurrentIndexTabUrlParams({ t: title });
    }
  } catch {
    // ignore
  }
}

// タイトルのUIを更新する共通関数
function updateTitleUI(title) {
  const titleInput = document.getElementById("pageTitle");
  if (titleInput) {
    // 入力中（フォーカスがある場合）は更新しない
    // これにより、ユーザーが入力中に他のタブからの更新で邪魔されることを防ぐ
    if (document.activeElement === titleInput) {
      return;
    }

    // 値が異なる場合のみ更新
    if (titleInput.value !== title) {
      titleInput.value = title;
    }
  }

  // ページタイトルも更新
  document.title = title;
}

let lastAppliedIndexTabTitle = null;

function applyTitleUIIfChanged(title) {
  if (!title || title === lastAppliedIndexTabTitle) return;
  updateTitleUI(title);
  lastAppliedIndexTabTitle = title;
}

// タイトルを読み込む関数
async function loadTitle() {
  const defaultTitle = chrome.i18n.getMessage("defaultTabTitle") || "Index Tab";

  // URL埋め込みがあれば優先（URLのみで状態管理）
  try {
    const currentTab = await chrome.tabs.getCurrent();
    const refUrl = currentTab && currentTab.url ? currentTab.url : (await getCurrentIndexTab())?.url;
    const t = getIndexTabTitleFromUrl(refUrl || window.location.href);
    if (t) return t;
  } catch {
    // ignore
  }

  return defaultTitle;
}

// ページタイトルの編集機能をセットアップ
let titleEditorInitialized = false;

async function setupTitleEditor() {
  if (titleEditorInitialized) return;

  const titleInput = document.getElementById("pageTitle");

  if (!titleInput) return;
  titleEditorInitialized = true;

  // 保存されたタイトルを読み込む
  const savedTitle = await loadTitle();
  applyTitleUIIfChanged(savedTitle);

  let saveTitleTimeout = null;

  let isComposing = false;

  const handleInput = () => {
    // IME変換中は無視
    if (isComposing) {
      return;
    }

    const defaultTitle =
      chrome.i18n.getMessage("defaultTabTitle") || "Index Tab";
    const newTitle = titleInput.value || defaultTitle;
    document.title = newTitle;

    // デバウンス処理：入力が止まってから500ms後に保存
    if (saveTitleTimeout) {
      clearTimeout(saveTitleTimeout);
    }
    saveTitleTimeout = setTimeout(async () => {
      await saveTitle(newTitle);
    }, 500);
  };

  titleInput.addEventListener("compositionstart", () => {
    isComposing = true;
    console.log("compositionstart");
  });

  titleInput.addEventListener("compositionend", () => {
    isComposing = false;
    // fallback: compositionend後にタイトルを保存
    handleInput();
  });

  // タイトル変更時にページタイトルを更新
  titleInput.addEventListener("input", handleInput);
}

// メニュードロップダウンの機能をセットアップ
function setupMenuDropdown() {
  const dropdownButton = document.getElementById("menuDropdownButton");
  const dropdownMenu = document.getElementById("menuDropdownMenu");
  const dropdownItems = document.querySelectorAll(".menu-dropdown-item");

  if (!dropdownButton || !dropdownMenu) return;

  // ドロップダウンボタンのクリック
  dropdownButton.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = dropdownMenu.classList.contains("show");
    if (isOpen) {
      dropdownMenu.classList.remove("show");
      dropdownButton.classList.remove("active");
    } else {
      dropdownMenu.classList.add("show");
      dropdownButton.classList.add("active");
    }
  });

  // メニューアイテムのクリック
  dropdownItems.forEach((item) => {
    item.addEventListener("click", async (e) => {
      e.stopPropagation();
      const action = item.dataset.action;

      // メニューを閉じる
      dropdownMenu.classList.remove("show");
      dropdownButton.classList.remove("active");

      await performIndexTabAction(action);
    });
  });

  // 外側をクリックしたらメニューを閉じる
  document.addEventListener("click", () => {
    if (dropdownMenu.classList.contains("show")) {
      dropdownMenu.classList.remove("show");
      dropdownButton.classList.remove("active");
    }
  });
}

async function performIndexTabAction(action, targetTab) {
  if (action === "toggle-sidepanel") {
    try {
      if (!chrome.sidePanel || !chrome.sidePanel.open) {
        throw new Error("sidePanel API is not available");
      }
      const window = await chrome.windows.getCurrent();
      await chrome.sidePanel.open({ windowId: window.id });
    } catch (error) {
      console.error("Failed to open side panel:", error);
    }
  } else if (action === "settings") {
    await openSettingsModal();
  } else if (action === "close-tab") {
    await closeCurrentIndexTab(targetTab);
  } else if (action === "reload-children") {
    await reloadCurrentIndexTabChildren(targetTab);
  } else if (action === "discard-children") {
    await discardCurrentIndexTabChildren(targetTab);
  } else if (action === "close-all") {
    const confirmed = confirm(chrome.i18n.getMessage("confirmCloseAll"));
    if (confirmed) await closeCurrentIndexTabAndChildren(targetTab);
  }
}

// 現在のIndex Tabの配下タブ（右側〜次のIndex Tab手前）をすべて再読み込み
async function reloadCurrentIndexTabChildren(targetTab) {
  try {
    const thisTab = targetTab || await getCurrentIndexTab();
    if (!thisTab || !thisTab.id) return;

    const allTabs = await queryAllTabsForContext();
    const tabIdsToReload = [];

    for (let i = thisTab.index + 1; i < allTabs.length; i++) {
      const tab = allTabs[i];
      if (tab.url && tab.url.startsWith(chrome.runtime.getURL("tabs.html"))) {
        break;
      }
      if (tab && typeof tab.id === "number") {
        tabIdsToReload.push(tab.id);
      }
    }

    await Promise.allSettled(
      tabIdsToReload.map(async (tabId) => {
        try {
          await chrome.tabs.reload(tabId);
        } catch {
          // ignore individual reload failures
        }
      })
    );
  } catch (error) {
    console.error("タブの再読み込みに失敗しました:", error);
  }
}

// 現在のIndex Tabの配下タブ（右側〜次のIndex Tab手前）をすべて休止（discard）
async function discardCurrentIndexTabChildren(targetTab) {
  try {
    if (!chrome.tabs || typeof chrome.tabs.discard !== "function") {
      throw new Error("tabs.discard API is not available");
    }

    const thisTab = targetTab || await getCurrentIndexTab();
    if (!thisTab || !thisTab.id) return;

    const allTabs = await queryAllTabsForContext();
    const tabIdsToDiscard = [];

    for (let i = thisTab.index + 1; i < allTabs.length; i++) {
      const tab = allTabs[i];
      if (tab.url && tab.url.startsWith(chrome.runtime.getURL("tabs.html"))) {
        break;
      }
      if (tab && typeof tab.id === "number") {
        tabIdsToDiscard.push(tab.id);
      }
    }

    await Promise.allSettled(
      tabIdsToDiscard.map(async (tabId) => {
        try {
          await chrome.tabs.discard(tabId);
        } catch {
          // ignore individual discard failures
        }
      })
    );
  } catch (error) {
    console.error("タブの休止に失敗しました:", error);
  }
}

async function openSettingsModal() {
  const settingsModal = document.getElementById("settingsModal");
  if (!settingsModal) return;

  await loadSettings();
  settingsModal.classList.add("show");
}

// 設定モーダルのセットアップ
function setupSettingsPopup() {
  const settingsModal = document.getElementById("settingsModal");
  const settingsPopup = document.getElementById("settingsPopup");
  const closeButton = document.getElementById("closeSettingsButton");
  const settingsButton = document.getElementById("settingsButton");
  const iconClickActionSelect = document.getElementById("iconClickAction");
  const newIndexTabColorSelect = document.getElementById("newIndexTabColor");
  const tabListWheelBehaviorSelect = document.getElementById(
    "tabListWheelBehavior"
  );
  const customContextMenuSelect = document.getElementById("customContextMenu");
  const themeSelect = document.getElementById("theme");

  if (
    !settingsModal ||
    !settingsPopup ||
    !closeButton ||
    !iconClickActionSelect ||
    !newIndexTabColorSelect ||
    !tabListWheelBehaviorSelect ||
    !customContextMenuSelect
  )
    return;

  if (settingsButton) {
    settingsButton.addEventListener("click", async (e) => {
      e.stopPropagation();
      await openSettingsModal();
    });
  }

  // 閉じるボタンクリックでモーダルを閉じる
  closeButton.addEventListener("click", (e) => {
    e.stopPropagation();
    settingsModal.classList.remove("show");
  });

  // モーダル背景（オーバーレイ）をクリックしたら閉じる
  settingsModal.addEventListener("click", (e) => {
    if (e.target === settingsModal) {
      settingsModal.classList.remove("show");
    }
  });

  // ポップアップ内クリックは伝播を止める（モーダルが閉じないように）
  settingsPopup.addEventListener("click", (e) => {
    e.stopPropagation();
  });

  // 設定変更時に保存
  iconClickActionSelect.addEventListener("change", async (e) => {
    const action = e.target.value;
    await chrome.storage.local.set({ iconClickAction: action });
  });

  // 新しいIndex Tabの色設定変更時に保存
  newIndexTabColorSelect.addEventListener("change", async (e) => {
    const color = e.target.value;
    await chrome.storage.local.set({ newIndexTabColor: color });
  });

  tabListWheelBehaviorSelect.addEventListener("change", async (e) => {
    const behavior = e.target.value;
    tabListWheelBehavior = behavior || TAB_LIST_WHEEL_BEHAVIOR_DEFAULT;
    await chrome.storage.local.set({ [TAB_LIST_WHEEL_BEHAVIOR_KEY]: tabListWheelBehavior });
  });

  customContextMenuSelect.addEventListener("change", async (e) => {
    customContextMenu = e.target.value;
    await chrome.storage.local.set({ [CUSTOM_CONTEXT_MENU_KEY]: customContextMenu });
  });

  if (themeSelect) {
    themeSelect.addEventListener("change", async (e) => {
      applyTheme(e.target.value);
      await chrome.storage.local.set({ [THEME_KEY]: themeSetting });
    });
  }
}

// 設定を読み込む
async function loadSettings() {
  const iconClickActionSelect = document.getElementById("iconClickAction");
  const newIndexTabColorSelect = document.getElementById("newIndexTabColor");
  const tabListWheelBehaviorSelect = document.getElementById(
    "tabListWheelBehavior"
  );
  const customContextMenuSelect = document.getElementById("customContextMenu");
  const themeSelect = document.getElementById("theme");

  if (!iconClickActionSelect || !newIndexTabColorSelect || !tabListWheelBehaviorSelect || !customContextMenuSelect) return;

  // ストレージから設定を取得
  const result = await chrome.storage.local.get([
    "iconClickAction",
    "newIndexTabColor",
    TAB_LIST_WHEEL_BEHAVIOR_KEY,
    CUSTOM_CONTEXT_MENU_KEY,
    THEME_KEY,
  ]);
  const action = result.iconClickAction || "openSidePanel"; // デフォルトはサイドパネルを開く
  const color = result.newIndexTabColor || "rotate"; // デフォルトは順番に変える
  const wheelBehavior = result[TAB_LIST_WHEEL_BEHAVIOR_KEY] || TAB_LIST_WHEEL_BEHAVIOR_DEFAULT;

  // selectの値を設定
  iconClickActionSelect.value = action;
  newIndexTabColorSelect.value = color;
  tabListWheelBehaviorSelect.value = wheelBehavior;
  tabListWheelBehavior = wheelBehavior;
  customContextMenu = result[CUSTOM_CONTEXT_MENU_KEY] || "enabled";
  customContextMenuSelect.value = customContextMenu;
  if (themeSelect) {
    themeSetting = result[THEME_KEY] || THEME_DEFAULT;
    themeSelect.value = themeSetting;
  }
  applyTheme(result[THEME_KEY] || THEME_DEFAULT);
}

async function syncIndexTabUiFromTabUpdate(tab) {
  if (!tab || typeof tab.id !== "number" || !tab.url) return;
  if (!tab.url.startsWith(chrome.runtime.getURL("tabs.html"))) return;

  const currentIndexTab = await getCurrentIndexTab();
  if (!currentIndexTab || currentIndexTab.id !== tab.id) return;

  const color = getIndexTabColorFromUrl(tab.url) || DEFAULT_COLOR;
  const title = getIndexTabTitleFromUrl(tab.url) || getDefaultIndexTabTitle();

  applyColorUIIfChanged(color);
  applyTitleUIIfChanged(title);
}

// 現在のIndex Tabのみを閉じる
async function closeCurrentIndexTab(targetTab) {
  try {
    const currentIndexTab = await getCurrentIndexTab();
    const thisTab = targetTab || currentIndexTab;
    if (!thisTab || !thisTab.id) return;

    // 閉じる前に左側の最も近いIndex Tabをアクティブにする
    if (currentIndexTab?.id === thisTab.id) await activateLeftIndexTab(thisTab);

    // タブを閉じる
    await chrome.tabs.remove(thisTab.id);
  } catch (error) {
    console.error("Index Tabの削除に失敗しました:", error);
  }
}

// 現在のIndex Tabとその配下のすべてのタブを閉じる
async function closeCurrentIndexTabAndChildren(targetTab) {
  try {
    const currentIndexTab = await getCurrentIndexTab();
    const thisTab = targetTab || currentIndexTab;
    if (!thisTab || !thisTab.id) return;

    const allTabs = await queryAllTabsForContext();

    // 閉じるタブのIDリストを作成
    const tabIdsToClose = [thisTab.id];

    // このIndex Tabの配下のタブを見つける
    for (let i = thisTab.index + 1; i < allTabs.length; i++) {
      const tab = allTabs[i];
      // 次のIndex Tabが見つかったら終了
      if (tab.url && tab.url.startsWith(chrome.runtime.getURL("tabs.html"))) {
        break;
      }
      tabIdsToClose.push(tab.id);
    }

    // 閉じる前に左側の最も近いIndex Tabをアクティブにする
    if (currentIndexTab?.id === thisTab.id) await activateLeftIndexTab(thisTab);

    // すべてのタブを閉じる
    await chrome.tabs.remove(tabIdsToClose);
  } catch (error) {
    console.error("タブの削除に失敗しました:", error);
  }
}

// 左側の最も近いIndex Tabをアクティブにする
async function activateLeftIndexTab(currentTab) {
  try {
    const allTabs = await queryAllTabsForContext();

    // 現在のタブより左側のIndex Tabを探す
    let leftIndexTab = null;
    for (let i = currentTab.index - 1; i >= 0; i--) {
      const tab = allTabs[i];
      if (tab.url && tab.url.startsWith(chrome.runtime.getURL("tabs.html"))) {
        leftIndexTab = tab;
        break;
      }
    }

    // 左側にIndex Tabがあればアクティブにする
    if (leftIndexTab) {
      await activateTab(leftIndexTab.id);
    }
  } catch (error) {
    console.error("Index Tabのアクティブ化に失敗しました:", error);
  }
}

let updatingIndexTabBar = false;
let lastIndexTabsState = null; // 前回のタブ状態をキャッシュ

// Index Tabタブバーの表示を更新
async function updateIndexTabBar() {
  // 既に更新中の場合はスキップ
  if (updatingIndexTabBar) {
    return;
  }

  const tabBar = document.getElementById("indexTabBar");
  if (!tabBar) return;

  updatingIndexTabBar = true;

  try {
    // サイドパネルかどうかを判定
    const currentTab = await chrome.tabs.getCurrent();
    let thisTab;

    if (!currentTab) {
      // サイドパネルの場合は、getCurrentIndexTab()で基準となるIndex Tabを取得
      thisTab = await getCurrentIndexTab();
      // thisTabがnullでも処理を続ける（すべてのIndex TabをisActive=falseで表示）
    } else {
      // Index Tabページの場合は「このページ自身がアクティブか」をIDで判定
      // urlフィルタは実装差があるため避ける
      const activeTab = await queryActiveTabForContext();
      if (!activeTab || activeTab.id !== currentTab.id) {
        return;
      }
      thisTab = currentTab;
    }

    const allTabs = await queryAllTabsForContext();

    // このウィンドウ内のすべてのIndex Tabページを取得
    const indexTabs = allTabs.filter(
      (tab) => tab.url && tab.url.startsWith(chrome.runtime.getURL("tabs.html"))
    );

    // 各タブの色とタイトルを取得して状態を作成
    const indexTabsData = [];
    for (const indexTab of indexTabs) {
      const defaultTitle = chrome.i18n.getMessage("defaultTabTitle") || "Index Tab";

      // URL埋め込みがあれば優先
      const urlColor = getIndexTabColorFromUrl(indexTab.url);
      const urlTitle = getIndexTabTitleFromUrl(indexTab.url);

      // URLのみを参照（未設定ならデフォルト）
      const color = urlColor || DEFAULT_COLOR;
      const title = urlTitle || defaultTitle;

      // このIndexTabの右側にあるタブ数をカウント
      const indexTabPosition = allTabs.findIndex((t) => t.id === indexTab.id);
      let tabCount = 0;
      if (indexTabPosition !== -1) {
        // 次のIndexTabまでのタブ数をカウント
        for (let i = indexTabPosition + 1; i < allTabs.length; i++) {
          const tab = allTabs[i];
          if (
            tab.url &&
            tab.url.startsWith(chrome.runtime.getURL("tabs.html"))
          ) {
            break; // 次のIndexTabが見つかったら終了
          }
          tabCount++;
        }
      }

      indexTabsData.push({
        id: indexTab.id,
        index: indexTab.index,
        color: color,
        title: title,
        isActive: thisTab ? indexTab.id === thisTab.id : false,
        tabCount: tabCount,
      });
    }

    let shouldShowAddStartButton = false;
    if (!currentTab && indexTabsData.length > 0) {
      const firstIndexTabIndex = Math.min(...indexTabsData.map((t) => t.index));
      shouldShowAddStartButton = allTabs
        .slice(0, firstIndexTabIndex)
        .some(
          (tab) =>
            !(
              tab.url &&
              tab.url.startsWith(chrome.runtime.getURL("tabs.html"))
            )
        );
    }

    // 前回の状態と比較
    const currentState = JSON.stringify({
      indexTabsData,
      shouldShowAddStartButton,
    });
    if (lastIndexTabsState === currentState) {
      // 変更がない場合は何もしない
      return;
    }

    // 状態を更新
    lastIndexTabsState = currentState;

    // タブバーをクリア
    tabBar.innerHTML = "";

    // タブバーにタブがない場合（Index Tabが0件）は案内を表示
    if (indexTabsData.length === 0) {
      const message =
        chrome.i18n.getMessage("noIndexTabBarMessage") ||
        "Index Tabがありません";
      const emptyElement = document.createElement("div");
      emptyElement.className = "index-tab-bar-empty";

      const messageElement = document.createElement("span");
      messageElement.className = "index-tab-bar-empty-message";
      messageElement.textContent = message;

      const createButton = document.createElement("button");
      createButton.type = "button";
      createButton.className = "index-tab-bar-empty-add-button";
      createButton.textContent = "+";
      const createTitle =
        chrome.i18n.getMessage("createIndexTabAtStart") ||
        chrome.i18n.getMessage("commandCreateIndexTab") ||
        "一番左にIndex Tabを作成";
      createButton.title = createTitle;
      createButton.setAttribute("aria-label", createTitle);
      createButton.addEventListener("click", async (e) => {
        e.stopPropagation();
        await createIndexTabAtStart();
      });

      emptyElement.appendChild(messageElement);
      emptyElement.appendChild(createButton);
      tabBar.appendChild(emptyElement);
      return;
    }

    // 最左のIndex Tabより左に通常タブがある場合は、常に先頭追加ボタンを表示する
    if (shouldShowAddStartButton) {
      const addStartTab = document.createElement("button");
      addStartTab.type = "button";
      addStartTab.className = "index-tab-add-start";
      addStartTab.textContent = "+";

      const addStartTitle =
        chrome.i18n.getMessage("createIndexTabAtStart") ||
        "一番左にIndex Tabを作成";
      addStartTab.title = addStartTitle;
      addStartTab.setAttribute("aria-label", addStartTitle);

      addStartTab.addEventListener("click", async (e) => {
        e.stopPropagation();
        await createIndexTabAtStart();
      });

      tabBar.appendChild(addStartTab);
    }

    // 各Index Tabページのタブを作成
    for (const tabData of indexTabsData) {
      const tabElement = document.createElement("div");
      tabElement.className = "index-tab";
      tabElement.dataset.tabId = tabData.id;
      tabElement.dataset.tabIndex = tabData.index;

      // アクティブなIndex Tabのみドラッグ可能にする
      if (tabData.isActive) {
        tabElement.classList.add("active");
        tabElement.draggable = true;
      } else {
        tabElement.draggable = false;
      }

      const faviconSvg = `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
        <rect x="2" y="2" width="96" height="96" rx="18" fill="${encodeURIComponent(
        tabData.color
      )}"/>
        <line x1="23" y1="15" x2="23" y2="85" stroke="white" stroke-width="11" stroke-linecap="round"/>
        <path d="M 38 50 L 75 50 M 75 50 L 63 36 M 75 50 L 63 64" stroke="white" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      </svg>`;

      const favicon = document.createElement("img");
      favicon.className = "index-tab-favicon";
      favicon.src = faviconSvg;

      const titleElement = document.createElement("span");
      titleElement.className = "index-tab-title";
      titleElement.textContent = tabData.title;

      // バッジを作成（常に表示）
      const badge = document.createElement("span");
      badge.className = "index-tab-badge";
      badge.textContent = tabData.tabCount;
      badge.title = tabData.title;
      badge.style.backgroundColor = tabData.color;

      tabElement.appendChild(favicon);
      tabElement.appendChild(titleElement);
      tabElement.appendChild(badge);

      // クリックでそのIndex Tabに切り替え
      const targetTabId = tabData.id;
      tabElement.addEventListener("click", async (e) => {
        // ドラッグ中は無視
        if (tabElement.classList.contains("drag-over")) return;
        await activateTab(targetTabId);
      });

      // マウス中央クリック（ホイールクリック）でそのIndex Tabだけ閉じる（配下のタブは閉じない）
      tabElement.addEventListener("auxclick", async (e) => {
        if (e.button !== 1) return;

        // ドラッグ操作と競合しないよう、ドラッグ中は無視
        if (tabElement.classList.contains("dragging")) return;

        e.preventDefault();
        e.stopPropagation();

        // 現在表示中（アクティブ）のIndex Tabを閉じる場合は、左側のIndex Tabがあればそれをアクティブにする。
        // 左にIndex Tabがなければ何もしない。
        if (tabElement.classList.contains("active")) {
          try {
            const closingTab = await chrome.tabs.get(targetTabId);
            if (closingTab) {
              await activateLeftIndexTab(closingTab);
            }
          } catch (error) {
            console.error("左側Index Tabのアクティブ化に失敗しました:", error);
          }
        }
        await closeTab(targetTabId);
      });

      // アクティブなIndex Tabの場合のみ、ドラッグ&ドロップイベントを設定
      if (tabData.isActive) {
        // ドラッグ開始イベント
        tabElement.addEventListener("dragstart", (e) => {
          tabElement.classList.add("dragging");
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", `indextab-${tabData.id}`);
        });

        // ドラッグ終了イベント
        tabElement.addEventListener("dragend", () => {
          tabElement.classList.remove("dragging");
          // すべてのドラッグオーバー表示をクリア
          document.querySelectorAll(".index-tab").forEach((item) => {
            item.classList.remove("drag-over-left", "drag-over-right");
          });
        });
      }

      // すべてのIndex Tabタブでドロップを受け入れる
      tabElement.addEventListener("dragover", (e) => {
        e.preventDefault();
        const dragData = e.dataTransfer.types.includes("text/plain");
        if (!dragData) return;

        // dragstartでセットしたデータは取得できないが、effectAllowedで判定できる
        // または、ドラッグ中の要素が.draggingクラスを持つかで判定
        const draggingIndexTab = document.querySelector(".index-tab.dragging");

        if (draggingIndexTab) {
          // Index Tabの並び替え: タブの間に線を表示
          tabElement.classList.remove("drag-over-tab");
          const rect = tabElement.getBoundingClientRect();
          const midpoint = rect.left + rect.width / 2;

          if (e.clientX < midpoint) {
            tabElement.classList.add("drag-over-left");
            tabElement.classList.remove("drag-over-right");
          } else {
            tabElement.classList.add("drag-over-right");
            tabElement.classList.remove("drag-over-left");
          }
        } else {
          // 通常タブのドラッグ: タブ全体を強調表示
          tabElement.classList.remove("drag-over-left", "drag-over-right");
          tabElement.classList.add("drag-over-tab");
        }

        e.dataTransfer.dropEffect = "move";
      });

      tabElement.addEventListener("dragleave", () => {
        tabElement.classList.remove(
          "drag-over-left",
          "drag-over-right",
          "drag-over-tab"
        );
      });

      // ドロップイベント
      tabElement.addEventListener("drop", async (e) => {
        e.preventDefault();
        tabElement.classList.remove(
          "drag-over-left",
          "drag-over-right",
          "drag-over-tab"
        );

        const draggedData = e.dataTransfer.getData("text/plain");

        // Index Tabのドラッグかどうかを判定
        if (draggedData.startsWith("indextab-")) {
          const draggedTabId = parseInt(draggedData.replace("indextab-", ""));
          if (!draggedTabId || draggedTabId === targetTabId) return;

          try {
            // ドロップ位置を判定
            const rect = tabElement.getBoundingClientRect();
            const midpoint = rect.left + rect.width / 2;
            const dropToLeft = e.clientX < midpoint;

            // Index Tabとその配下のタブをまとめて移動
            await moveIndexTabGroup(draggedTabId, targetTabId, dropToLeft);
          } catch (error) {
            console.error("Index Tabの移動に失敗しました:", error);
          }
        } else {
          const draggedTabId = parseInt(draggedData, 10);
          if (!draggedTabId) return;
          const tabIds = getDraggedTabIds(draggedTabId).slice();

          try {
            await moveTabsToIndexTabGroupEnd(tabIds, targetTabId);
          } catch (error) {
            console.error("タブの移動に失敗しました:", error);
          }
        }
      });

      tabBar.appendChild(tabElement);
    }

    const addEndTab = document.createElement("button");
    addEndTab.type = "button";
    addEndTab.className = "index-tab-add-end";
    addEndTab.textContent = "+";

    const addEndTitle =
      chrome.i18n.getMessage("createIndexTabAtEnd") ||
      "一番右にIndex Tabを作成";
    addEndTab.title = addEndTitle;
    addEndTab.setAttribute("aria-label", addEndTitle);

    addEndTab.addEventListener("click", async (e) => {
      e.stopPropagation();
      const allTabs = await queryAllTabsForContext();
      await addIndexTabAtPosition(allTabs.length);
    });

    tabBar.appendChild(addEndTab);
  } catch (error) {
    console.error("タブバーの更新に失敗しました:", error);
  } finally {
    updatingIndexTabBar = false;
  }
}

let scheduledIndexTabBarUpdateTimer = null;

// クリック/ドラッグ中の再描画は、mousedown〜mouseup 間にDOMが差し替わって
// click が失われたり、D&Dが破綻する原因になるため、ユーザー操作中は延期する。
let activePointerCount = 0;
let activeDragCount = 0;
let deferredTabListUpdate = false;
let deferredIndexTabBarUpdate = false;
let deferredFlushTimer = null;
let pendingTabListUpdateResolvers = [];
let pendingIndexTabBarUpdateResolvers = [];

function isUserInteracting() {
  return activePointerCount > 0 || activeDragCount > 0;
}

function requestFlushDeferredRenders() {
  if (deferredFlushTimer) return;
  deferredFlushTimer = setTimeout(() => {
    deferredFlushTimer = null;
    if (isUserInteracting()) return;

    const shouldUpdateTabList = deferredTabListUpdate;
    const shouldUpdateIndexTabBar = deferredIndexTabBarUpdate;
    deferredTabListUpdate = false;
    deferredIndexTabBarUpdate = false;

    if (shouldUpdateIndexTabBar) scheduleUpdateIndexTabBar(0);
    if (shouldUpdateTabList) scheduleUpdateTabList(0);
  }, 0);
}

function settlePendingTabListUpdates() {
  if (pendingTabListUpdateResolvers.length === 0) return;
  const resolvers = pendingTabListUpdateResolvers;
  pendingTabListUpdateResolvers = [];
  for (const resolve of resolvers) {
    try {
      resolve();
    } catch {
      // ignore
    }
  }
}

function settlePendingIndexTabBarUpdates() {
  if (pendingIndexTabBarUpdateResolvers.length === 0) return;
  const resolvers = pendingIndexTabBarUpdateResolvers;
  pendingIndexTabBarUpdateResolvers = [];
  for (const resolve of resolvers) {
    try {
      resolve();
    } catch {
      // ignore
    }
  }
}

// 直呼び/await 用: 操作中なら延期し、更新が実行されたタイミングで resolve する
function requestUpdateTabListNow() {
  if (isUserInteracting()) {
    deferredTabListUpdate = true;
    requestFlushDeferredRenders();
    return new Promise((resolve) => pendingTabListUpdateResolvers.push(resolve));
  }

  return updateTabList()
    .catch((error) => {
      console.error("タブの更新に失敗しました:", error);
    })
    .finally(() => {
      settlePendingTabListUpdates();
    });
}

function requestUpdateIndexTabBarNow() {
  if (isUserInteracting()) {
    deferredIndexTabBarUpdate = true;
    requestFlushDeferredRenders();
    return new Promise((resolve) =>
      pendingIndexTabBarUpdateResolvers.push(resolve)
    );
  }

  return updateIndexTabBar()
    .catch((error) => {
      console.error("タブバーの更新に失敗しました:", error);
    })
    .finally(() => {
      settlePendingIndexTabBarUpdates();
    });
}

function setupUserInteractionGuards() {
  // capture で拾う: DOM差し替えの影響を受けにくい
  window.addEventListener(
    "pointerdown",
    () => {
      activePointerCount++;
    },
    true
  );

  const endPointer = () => {
    activePointerCount = Math.max(0, activePointerCount - 1);
    if (!isUserInteracting()) requestFlushDeferredRenders();
  };

  window.addEventListener("pointerup", endPointer, true);
  window.addEventListener("pointercancel", endPointer, true);

  // フォーカス喪失時にリセット（ドラッグ中に外へ出た等の取りこぼし対策）
  window.addEventListener(
    "blur",
    () => {
      activePointerCount = 0;
      activeDragCount = 0;
      requestFlushDeferredRenders();
    },
    true
  );

  window.addEventListener(
    "dragstart",
    () => {
      activeDragCount++;
    },
    true
  );

  const endDrag = () => {
    activeDragCount = Math.max(0, activeDragCount - 1);
    if (!isUserInteracting()) requestFlushDeferredRenders();
  };

  window.addEventListener("dragend", endDrag, true);
  window.addEventListener("drop", endDrag, true);
}

function scheduleUpdateIndexTabBar(delayMs = 50) {
  if (scheduledIndexTabBarUpdateTimer) {
    clearTimeout(scheduledIndexTabBarUpdateTimer);
  }

  // 操作中なら呼び出し時点で一律延期する
  if (isUserInteracting()) {
    deferredIndexTabBarUpdate = true;
    requestFlushDeferredRenders();
    return;
  }

  scheduledIndexTabBarUpdateTimer = setTimeout(() => {
    scheduledIndexTabBarUpdateTimer = null;

    // 実行時点で操作中なら、終了後にまとめて再実行する
    if (isUserInteracting()) {
      deferredIndexTabBarUpdate = true;
      requestFlushDeferredRenders();
      return;
    }

    updateIndexTabBar()
      .catch((error) => {
        console.error("タブバーの更新に失敗しました:", error);
      })
      .finally(() => {
        settlePendingIndexTabBarUpdates();
      });
  }, delayMs);
}

let indexTabBarDropInitialized = false;

function setupIndexTabBarDropTarget() {
  if (indexTabBarDropInitialized) return;
  const tabBar = document.getElementById("indexTabBar");
  if (!tabBar) return;

  indexTabBarDropInitialized = true;

  tabBar.addEventListener("dragover", (e) => {
    // 個別のIndex Tab要素に対するdragoverは既存ハンドラが担当
    const target = e.target;
    if (target && target.closest && target.closest(".index-tab")) return;

    const draggingIndexTab = document.querySelector(".index-tab.dragging");
    if (draggingIndexTab) return;

    const hasPlain = e.dataTransfer && e.dataTransfer.types
      ? e.dataTransfer.types.includes("text/plain")
      : false;
    if (!hasPlain) return;

    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  });

  tabBar.addEventListener("drop", async (e) => {
    // 個別のIndex Tab要素に対するdropは既存ハンドラが担当
    const target = e.target;
    if (target && target.closest && target.closest(".index-tab")) return;

    const draggingIndexTab = document.querySelector(".index-tab.dragging");
    if (draggingIndexTab) return;

    e.preventDefault();

    const draggedData = e.dataTransfer ? e.dataTransfer.getData("text/plain") : "";
    if (!draggedData || draggedData.startsWith("indextab-")) return;

    const draggedTabId = parseInt(draggedData, 10);
    if (!draggedTabId) return;
    const tabIds = getDraggedTabIds(draggedTabId).slice();

    // タブバー上の空き領域にドロップされた場合は、アクティブなIndex Tab配下へ入れる
    let targetIndexTabId = null;
    const activeIndexTabEl = document.querySelector(".index-tab.active");
    if (activeIndexTabEl && activeIndexTabEl.dataset && activeIndexTabEl.dataset.tabId) {
      const parsed = parseInt(activeIndexTabEl.dataset.tabId, 10);
      if (parsed) targetIndexTabId = parsed;
    }

    if (!targetIndexTabId) {
      const currentIndexTab = await getCurrentIndexTab();
      if (currentIndexTab && currentIndexTab.id) targetIndexTabId = currentIndexTab.id;
    }

    if (!targetIndexTabId) return;

    try {
      await moveTabsToIndexTabGroupEnd(tabIds, targetIndexTabId);
    } catch (error) {
      console.error("タブの移動に失敗しました:", error);
    }
  });
}

// Index Tabページ間のナビゲーション機能をセットアップ
let indexNavigationInitialized = false;

function setupIndexNavigation() {
  // 初期表示
  requestUpdateIndexTabBarNow();

  // タブバー空き領域へのdrop対応
  setupIndexTabBarDropTarget();

  // リスナーは一度だけ登録
  if (!indexNavigationInitialized) {
    indexNavigationInitialized = true;

    // タブの変更時に更新（サイドパネルでは自ウィンドウの変更のみ）
    chrome.tabs.onActivated.addListener(async (activeInfo) => {
      if (!(await shouldHandleEventForWindow(activeInfo.windowId))) return;
      scheduleUpdateIndexTabBar();
    });
    chrome.tabs.onCreated.addListener(async (tab) => {
      if (!(await shouldHandleEventForWindow(tab.windowId))) return;
      scheduleUpdateIndexTabBar();
    });
    chrome.tabs.onRemoved.addListener(async (_tabId, removeInfo) => {
      if (!(await shouldHandleEventForWindow(removeInfo.windowId))) return;
      scheduleUpdateIndexTabBar();
    });
    chrome.tabs.onMoved.addListener(async (_tabId, moveInfo) => {
      if (!(await shouldHandleEventForWindow(moveInfo.windowId))) return;
      scheduleUpdateIndexTabBar();
    });
    chrome.tabs.onUpdated.addListener(async (_tabId, _changeInfo, tab) => {
      if (!(await shouldHandleEventForWindow(tab.windowId))) return;
      scheduleUpdateIndexTabBar();
    });
    chrome.tabs.onAttached.addListener(async (_tabId, attachInfo) => {
      if (!(await shouldHandleEventForWindow(attachInfo.newWindowId))) return;
      scheduleUpdateIndexTabBar();
    });
    chrome.tabs.onDetached.addListener(async (_tabId, detachInfo) => {
      if (!(await shouldHandleEventForWindow(detachInfo.oldWindowId))) return;
      scheduleUpdateIndexTabBar();
    });
  }
}

// 拡張機能のタブかどうかを判定する関数
function isExtensionTab(url) {
  return url && url.startsWith(chrome.runtime.getURL(""));
}

// Index Tabグループ（Index Tabとその配下のタブ）を移動する関数
async function moveIndexTabGroup(
  draggedIndexTabId,
  targetIndexTabId,
  insertBefore
) {
  try {
    // 全タブを取得
    const allTabs = await queryAllTabsForContext();

    // ドラッグされたIndex Tabとターゲットのインデックスを取得
    const draggedIndexTab = allTabs.find((t) => t.id === draggedIndexTabId);
    const targetIndexTab = allTabs.find((t) => t.id === targetIndexTabId);

    if (!draggedIndexTab || !targetIndexTab) return;

    // ドラッグされたIndex Tabの配下のタブを取得
    const draggedGroupTabs = [];
    draggedGroupTabs.push(draggedIndexTab);

    for (let i = draggedIndexTab.index + 1; i < allTabs.length; i++) {
      const tab = allTabs[i];
      if (tab.url && tab.url.startsWith(chrome.runtime.getURL("tabs.html"))) {
        break; // 次のIndex Tabが見つかったら終了
      }
      draggedGroupTabs.push(tab);
    }

    // 挿入先のインデックスを計算
    let insertIndex;
    if (insertBefore) {
      // ターゲットの左側に挿入
      insertIndex = targetIndexTab.index;
    } else {
      // ターゲットの右側（配下の末尾）に挿入
      // ターゲットの配下の最後のタブを探す
      let lastTabIndex = targetIndexTab.index;
      for (let i = targetIndexTab.index + 1; i < allTabs.length; i++) {
        const tab = allTabs[i];
        if (tab.url && tab.url.startsWith(chrome.runtime.getURL("tabs.html"))) {
          break; // 次のIndex Tabが見つかったら終了
        }
        lastTabIndex = tab.index;
      }
      insertIndex = lastTabIndex + 1;
    }

    // 移動方向によって処理を変える
    if (draggedIndexTab.index < insertIndex) {
      // 右方向への移動：後ろから順に移動
      const targetIndex = insertIndex - draggedGroupTabs.length;
      for (let i = draggedGroupTabs.length - 1; i >= 0; i--) {
        await chrome.tabs.move(draggedGroupTabs[i].id, {
          index: targetIndex + i,
        });
      }
    } else {
      // 左方向への移動：前から順に移動
      for (let i = 0; i < draggedGroupTabs.length; i++) {
        await chrome.tabs.move(draggedGroupTabs[i].id, {
          index: insertIndex + i,
        });
      }
    }

    // タブの移動が完全に反映されるまで少し待つ
    await new Promise((resolve) => setTimeout(resolve, 100));

    // キャッシュをクリアして強制的に更新
    lastIndexTabsState = null;
    await requestUpdateIndexTabBarNow();
  } catch (error) {
    console.error("Index Tabグループの移動に失敗しました:", error);
  }
} // 右側のタブを取得する関数

async function moveTabsToIndexTabGroupEnd(draggedTabIds, targetIndexTabId) {
  const allTabs = await queryAllTabsForContext();
  const indexTabUrlPrefix = chrome.runtime.getURL("tabs.html");
  const targetIndexTab = allTabs.find((t) => t.id === targetIndexTabId);
  if (!targetIndexTab) return;

  let insertIndex = allTabs.length;
  for (let i = targetIndexTab.index + 1; i < allTabs.length; i++) {
    const tab = allTabs[i];
    if (tab.url && tab.url.startsWith(indexTabUrlPrefix)) {
      insertIndex = tab.index;
      break;
    }
  }

  await moveTabsBeforeIndex(allTabs, draggedTabIds, insertIndex);
}

async function moveTabsBeforeIndex(allTabs, tabIds, insertIndex) {
  const selectedIds = new Set(tabIds);
  const movingTabs = allTabs.filter((tab) => selectedIds.has(tab.id) && !tab.pinned);
  const movingIds = new Set(movingTabs.map((tab) => tab.id));
  const orderedTabs = allTabs.slice();
  let nextId = allTabs.slice(insertIndex).find((tab) => !movingIds.has(tab.id))?.id;

  // Insert from right to left before a stable successor, preserving tab order.
  for (const tab of movingTabs.reverse()) {
    const from = orderedTabs.findIndex((item) => item.id === tab.id);
    const nextIndex = nextId === undefined
      ? orderedTabs.length
      : orderedTabs.findIndex((item) => item.id === nextId);
    const to = nextIndex - (from < nextIndex ? 1 : 0);
    if (from !== to) {
      await chrome.tabs.move(tab.id, { index: to });
      orderedTabs.splice(from, 1);
      orderedTabs.splice(to, 0, tab);
    }
    nextId = tab.id;
  }
}

async function getRightTabs() {
  try {
    // このIndex Tab自身の情報を取得
    const thisTab = await getCurrentIndexTab();
    if (!thisTab) {
      // サイドパネルで「左にIndex Tabがない」場合は、
      // 最左のIndex Tabより左にあるタブ一覧を表示する。
      // Index Tabが1つもない場合は、すべてのタブを表示する。
      // Index Tabページ側（getCurrent()が取れる）では従来通り
      if (!(await isSidePanelContext())) {
        hideHeaderForCurrentTabList = false;
        return [];
      }

      hideHeaderForCurrentTabList = true;
      const allTabs = await queryAllTabsForContext();
      const indexTabUrlPrefix = chrome.runtime.getURL("tabs.html");
      const leftmostIndexTab = allTabs.find(
        (tab) => tab.url && tab.url.startsWith(indexTabUrlPrefix)
      );

      if (!leftmostIndexTab) {
        return allTabs;
      }

      return allTabs.filter((tab) => tab.index < leftmostIndexTab.index);
    }

    hideHeaderForCurrentTabList = false;

    // 同じウィンドウのすべてのタブを取得
    const allTabs = await queryAllTabsForContext();

    // このタブのインデックスを取得
    const currentIndex = thisTab.index;

    // 右側のタブをフィルタリング
    const rightTabs = allTabs.filter((tab) => tab.index > currentIndex);

    // 右側に別の拡張機能タブがある場合、そこまでに制限
    const nextExtensionTabIndex = rightTabs.findIndex((tab) =>
      isExtensionTab(tab.url)
    );

    if (nextExtensionTabIndex !== -1) {
      return rightTabs.slice(0, nextExtensionTabIndex);
    }

    return rightTabs;
  } catch (error) {
    console.error("タブの取得に失敗しました:", error);
    return [];
  }
}

// タブをアクティブにする関数
async function activateTab(tabId) {
  try {
    // サイドパネルからのタブ切り替えは、ブラウザによってはフォーカスが当たらず
    // 「効かない」ように見えることがあるため、ウィンドウも明示的にフォーカスする
    if (await isSidePanelContext()) {
      const tab = await chrome.tabs.get(tabId);
      if (tab && typeof tab.windowId === "number") {
        await chrome.windows.update(tab.windowId, { focused: true });
      }
    }
    await chrome.tabs.update(tabId, { active: true });
  } catch (error) {
    console.error("タブの切り替えに失敗しました:", error);
  }
}

// タブを閉じる関数
async function closeTab(tabId) {
  try {
    await chrome.tabs.remove(tabId);
  } catch (error) {
    console.error("タブの削除に失敗しました:", error);
  }
}

// 指定されたタブの直後に新規タブを作成する関数
async function createNewTabAfter(tabId, tabIndex) {
  try {
    // 現在のタブ情報を取得
    const allTabs = await queryAllTabsForContext();
    const targetTab = allTabs.find((t) => t.id === tabId);

    if (!targetTab) {
      console.warn("新規タブの追加先が見つかりません:", tabId);
      return;
    }

    // ターゲットタブの直後の位置に新規タブを作成
    const newTab = await chrome.tabs.create({
      index: targetTab.index + 1,
      windowId: targetTab.windowId,
      active: true, // 新規タブをアクティブにする
    });
  } catch (error) {
    console.error("新規タブの作成に失敗しました:", error);
  }
}

// 現在のIndex Tab配下の末尾に新規タブを作成する関数
async function createNewTabAtEndOfCurrentIndexGroup() {
  try {
    const rightTabs = await getRightTabs();

    // 配下タブがある場合は最後のタブの直後へ、なければIndex Tab自身の直後へ
    const anchorTab =
      rightTabs && rightTabs.length > 0
        ? rightTabs[rightTabs.length - 1]
        : await getCurrentIndexTab();

    if (!anchorTab || !anchorTab.id) return;
    await createNewTabAfter(anchorTab.id, anchorTab.index);
  } catch (error) {
    console.error("末尾への新規タブ作成に失敗しました:", error);
  }
}

function setupTabContextMenu() {
  const tabList = document.getElementById("tabList");
  const indexTabBar = document.getElementById("indexTabBar");
  const menu = document.getElementById("tabContextMenu");
  if (!tabList || !menu) return;

  const buttons = Array.from(menu.querySelectorAll("button"));
  let targetTabId = null;
  let restoreSessionId = null;
  let generation = 0;

  function closeMenu() {
    menu.hidden = true;
    generation++;
  }

  document.addEventListener("contextmenu", (event) => {
    closeMenu();
    if (customContextMenu !== "enabled") return;

    const target = event.target;
    const tabItem = target.closest?.(".tab-item");
    const isTab = tabItem && tabList.contains(tabItem);
    const indexTabItem = target.closest?.(".index-tab");
    const isIndexTab = indexTabItem && indexTabBar?.contains(indexTabItem);
    const isBlankTarget =
      target === tabList ||
      (target.closest?.(".empty-message") && tabList.contains(target)) ||
      target === document.body ||
      target === document.querySelector(".container");
    if (!isTab && !isIndexTab && !isBlankTarget) return;

    if (!isTab && !isIndexTab) {
      const items = tabList.querySelectorAll(".tab-item");
      const bottom = items.length
        ? items[items.length - 1].getBoundingClientRect().bottom
        : tabList.getBoundingClientRect().top;
      if (event.clientY < bottom) return;
    }

    event.preventDefault();
    targetTabId = isTab ? Number(tabItem.dataset.tabId) :
      isIndexTab ? Number(indexTabItem.dataset.tabId) : null;
    restoreSessionId = null;
    const context = isTab ? "tab" : isIndexTab ? "index" : "blank";
    for (const button of buttons) {
      button.hidden = button.dataset.context !== context;
      if (button.dataset.action === "restore") button.disabled = true;
    }
    menu.hidden = false;
    menu.style.left = "0px";
    menu.style.top = "0px";
    const rect = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(0, Math.min(event.clientX, window.innerWidth - rect.width))}px`;
    menu.style.top = `${Math.max(0, Math.min(event.clientY, window.innerHeight - rect.height))}px`;
    menu.focus();

    if (context === "blank") {
      const currentGeneration = generation;
      chrome.sessions.getRecentlyClosed().then((sessions) => {
        if (generation !== currentGeneration || menu.hidden) return;
        const session = sessions.find((entry) => entry.tab?.sessionId);
        restoreSessionId = session?.tab.sessionId || null;
        const restoreButton = buttons.find((button) => button.dataset.action === "restore");
        restoreButton.disabled = !restoreSessionId;
      }).catch((error) => {
        console.error("閉じたタブの取得に失敗しました:", error);
      });
    }
  });

  menu.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const action = button.dataset.action;
    const tabId = targetTabId;
    const sessionId = restoreSessionId;
    closeMenu();
    try {
      if (action === "restore") {
        if (sessionId) await chrome.sessions.restore(sessionId);
      } else if (action === "new-tab") {
        if (tabId !== null) await createNewTabAfter(tabId);
        else await createNewTabAtEndOfCurrentIndexGroup();
      } else if (action === "add-index") {
        const tab = await chrome.tabs.get(tabId);
        await addIndexTabAtPosition(tab.index, tab.windowId, tab.pinned);
      } else if (action === "reload") {
        await chrome.tabs.reload(tabId);
      } else if (action === "duplicate") {
        await chrome.tabs.duplicate(tabId);
      } else if (action === "close") {
        await closeTab(tabId);
      } else if (button.dataset.context === "index") {
        const allTabs = await queryAllTabsForContext();
        const target = allTabs.find((tab) =>
          tab.id === tabId && tab.url?.startsWith(chrome.runtime.getURL("tabs.html"))
        );
        if (!target) throw new Error("対象のIndex Tabが見つかりません");
        await performIndexTabAction(action, target);
      }
    } catch (error) {
      console.error("コンテクストメニューの操作に失敗しました:", error);
    }
  });

  document.addEventListener("pointerdown", (event) => {
    if (!menu.hidden && !menu.contains(event.target)) closeMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (menu.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeMenu();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    event.stopPropagation();
    const available = buttons.filter((button) => !button.hidden && !button.disabled);
    const current = available.indexOf(document.activeElement);
    const direction = event.key === "ArrowDown" ? 1 : -1;
    const next = current === -1
      ? (direction === 1 ? 0 : available.length - 1)
      : (current + direction + available.length) % available.length;
    available[next]?.focus();
  }, true);
  window.addEventListener("blur", closeMenu);
  window.addEventListener("resize", closeMenu);
  document.addEventListener("scroll", (event) => {
    if (!menu.contains(event.target)) closeMenu();
  }, true);
}

function setupAddNewTabOnTabListBlankDblClick() {
  const tabListElement = document.getElementById("tabList");
  if (!tabListElement) return;

  tabListElement.addEventListener("dblclick", async (e) => {
    // クリック/ドラッグ中のDOM差し替え回避と整合
    if (isUserInteracting()) return;

    // 「余白部分」判定: tabList自身がターゲットであること（要素上のdblclickは除外）
    if (e.target !== tabListElement) return;

    // 「下の余白」判定: tab-item がある場合は最終要素の下側のみを対象にする
    const tabItems = tabListElement.querySelectorAll(".tab-item");
    if (tabItems && tabItems.length > 0) {
      const lastItem = tabItems[tabItems.length - 1];
      const lastRect = lastItem.getBoundingClientRect();
      if (typeof e.clientY === "number" && e.clientY < lastRect.bottom) {
        return;
      }
    }

    e.preventDefault();
    e.stopPropagation();
    await createNewTabAtEndOfCurrentIndexGroup();
  });
}

function setupWheelTabSwitchOnTabList() {
  const tabListElement = document.getElementById("tabList");
  if (!tabListElement) return;

  const outerElement = document.querySelector(".container") || document.body;

  // 仕様: サイドパネル表示時のみ、タブリスト上のホイール上下で前後タブへ切替
  // 連続イベント（特にトラックパッド）対策として、一定量のdeltaを積算しスロットルする
  let accumulatedDeltaY = 0;
  let lastWheelAt = 0;
  let lockedUntil = 0;
  const resetWindowMs = 250;
  const threshold = 20;
  const lockMs = 140;

  const shouldIgnoreWheelBecauseUi = (e) => {
    // 設定モーダル等の操作中は奪わない
    const settingsModal = document.getElementById("settingsModal");
    if (settingsModal && settingsModal.classList.contains("show")) return true;

    // 入力系の上では奪わない
    const target = e && e.target;
    if (target && target.closest) {
      if (target.closest("input, textarea, select, button")) return true;
      if (target.closest("#menuDropdownMenu, #colorPickerDropdownMenu")) return true;
    }
    return false;
  };

  const shouldHandleWheelInBottomWhitespace = (e) => {
    // tabListの外側、かつ「tabListの下」にいる場合のみ対象
    const target = e && e.target;
    if (target && target.closest && target.closest("#tabList")) return false;

    const rect = tabListElement.getBoundingClientRect();
    if (typeof e.clientY !== "number") return false;
    return e.clientY >= rect.bottom;
  };

  const handleWheelSwitch = async (e) => {
    // サイドパネル以外（Index Tabを通常タブで開いた場合）はスクロールを妨げない
    if (!cachedIsSidePanelContext) return;

    // 設定がスクロールの場合は従来通り（何もしない）
    if (tabListWheelBehavior !== "switchTabs") return;

    // ピンチズーム等の意図しないwheelは無視
    if (e.ctrlKey) return;

    if (shouldIgnoreWheelBecauseUi(e)) return;
    if (isUserInteracting()) return;

    const now = Date.now();
    if (now < lockedUntil) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    const dy = typeof e.deltaY === "number" ? e.deltaY : 0;
    if (dy === 0) return;

    // タブ切替を行う場合のみスクロールを抑止
    e.preventDefault();
    e.stopPropagation();

    if (now - lastWheelAt > resetWindowMs) {
      accumulatedDeltaY = 0;
    }
    lastWheelAt = now;
    accumulatedDeltaY += dy;

    if (Math.abs(accumulatedDeltaY) < threshold) return;

    const direction = accumulatedDeltaY > 0 ? 1 : -1;
    accumulatedDeltaY = 0;
    lockedUntil = now + lockMs;

    const tabItems = Array.from(tabListElement.querySelectorAll(".tab-item"));
    if (tabItems.length === 0) return;

    const activeEl = tabListElement.querySelector(".tab-item.active-tab");
    let targetIndex = -1;
    if (activeEl) {
      const currentIndex = tabItems.indexOf(activeEl);
      if (currentIndex === -1) return;
      targetIndex = currentIndex + direction;
    } else {
      // アクティブタブがこのリスト内に無い場合は「下方向」で先頭へ
      if (direction > 0) targetIndex = 0;
      else return;
    }

    if (targetIndex < 0 || targetIndex >= tabItems.length) return;

    const targetEl = tabItems[targetIndex];
    const tabId = targetEl && targetEl.dataset ? parseInt(targetEl.dataset.tabId, 10) : NaN;
    if (!tabId) return;

    await activateTab(tabId);
  };

  tabListElement.addEventListener(
    "wheel",
    async (e) => {
      try {
        await handleWheelSwitch(e);
      } catch (error) {
        console.error("ホイールによるタブ切り替えに失敗しました:", error);
      }
    },
    { passive: false }
  );

  // tabListの下の余白（.container / body）でもホイールで切替
  if (outerElement) {
    outerElement.addEventListener(
      "wheel",
      async (e) => {
        try {
          if (!shouldHandleWheelInBottomWhitespace(e)) return;
          await handleWheelSwitch(e);
        } catch (error) {
          console.error("ホイールによるタブ切り替えに失敗しました:", error);
        }
      },
      { passive: false }
    );
  }
}

// 一番左にIndex Tabを作成する関数
async function createIndexTabAtStart() {
  try {
    // インデックス0の位置に新しいIndex Tabページを作成
    const defaultTitle = chrome.i18n.getMessage("defaultTabTitle") || "Index Tab";
    const newColor = await getNextIndexTabColor();

    const newTab = await chrome.tabs.create({
      url: buildIndexTabUrl(null, { color: newColor, title: defaultTitle }),
      index: 0,
      active: true, // アクティブにする
    });

    // タブ作成が完全に反映されるまで少し待つ
    await new Promise((resolve) => setTimeout(resolve, 100));

    // キャッシュをクリアして強制的に更新
    lastIndexTabsState = null;
    await requestUpdateIndexTabBarNow();
  } catch (error) {
    console.error("Index Tabの作成に失敗しました:", error);
  }
}

// 現在位置にIndex Tabを作成する関数
async function createIndexTabAtCurrentPosition() {
  try {
    // 現在アクティブなタブの位置を取得（サイドパネル対応）
    const activeTab = await queryActiveTabForContext();
    if (!activeTab) return;

    // アクティブなタブと同じ位置に新しいIndex Tabページを作成
    const defaultTitle = chrome.i18n.getMessage("defaultTabTitle") || "Index Tab";
    const newColor = await getNextIndexTabColor();

    const newTab = await chrome.tabs.create({
      url: buildIndexTabUrl(null, { color: newColor, title: defaultTitle }),
      index: activeTab.index,
      windowId: activeTab.windowId,
      active: true, // アクティブにする
    });

    // タブ作成が完全に反映されるまで少し待つ
    await new Promise((resolve) => setTimeout(resolve, 100));

    // キャッシュをクリアして強制的に更新
    lastIndexTabsState = null;
    await requestUpdateIndexTabBarNow();
  } catch (error) {
    console.error("Index Tabの作成に失敗しました:", error);
  }
}

// タブリストを表示する関数
let draggedElement = null; // ドラッグ中の要素を保持
let selectionAnchorId = null;
let selectedTabIds = new Set();
let draggedTabIds = [];

function updateTabSelection(tabListElement) {
  tabListElement.querySelectorAll(".tab-item").forEach((item) => {
    item.classList.toggle("selected-tab", selectedTabIds.has(Number(item.dataset.tabId)));
  });
}

function getDraggedTabIds(draggedTabId) {
  return draggedElement && Number(draggedElement.dataset.tabId) === draggedTabId
    ? draggedTabIds
    : [draggedTabId];
}

// 現在のタブ一覧表示でヘッダーを隠すか（サイドパネルでIndex Tabが左に無いケース用）
let hideHeaderForCurrentTabList = false;

function displayTabs(tabs) {
  const tabListElement = document.getElementById("tabList");
  const headerElement = document.querySelector(".header");

  // ヘッダー表示制御（サイドパネルでIndex Tabが左に無いケースでは非表示）
  if (headerElement) {
    headerElement.style.display = hideHeaderForCurrentTabList ? "none" : "";
  }

  // 旧ロジック互換: 万が一 null が来た場合は空配列扱い
  if (tabs === null) {
    tabs = [];
  }

  const searchInput = document.getElementById("tabSearch");
  if (hideHeaderForCurrentTabList && searchInput) searchInput.value = "";
  const search = searchInput?.value.trim().toLowerCase() || "";
  const hasTabs = tabs.length > 0;
  if (search) {
    tabs = tabs.filter((tab) =>
      (tab.title || "").toLowerCase().includes(search) ||
      (tab.url || "").toLowerCase().includes(search)
    );
  }

  const visibleIds = new Set(tabs.filter((tab) => !tab.pinned).map((tab) => tab.id));
  selectedTabIds = new Set([...selectedTabIds].filter((id) => visibleIds.has(id)));
  if (!visibleIds.has(selectionAnchorId)) selectionAnchorId = null;

  if (tabs.length === 0) {
    const emptyMessage = search && hasTabs
      ? chrome.i18n.getMessage("noSearchResults") || "No matching tabs"
      : chrome.i18n.getMessage("emptyMessage");
    tabListElement.innerHTML = `<p class="empty-message">${emptyMessage}</p>`;
    return;
  }

  tabListElement.innerHTML = "";

  tabs.forEach((tab, index) => {
    const tabItem = document.createElement("div");
    tabItem.className = "tab-item";
    // アクティブなタブの場合はクラスを追加
    if (tab.active) {
      tabItem.classList.add("active-tab");
    }
    if (selectedTabIds.has(tab.id)) {
      tabItem.classList.add("selected-tab");
    }
    tabItem.dataset.tabId = tab.id;
    tabItem.dataset.tabIndex = index;
    tabItem.dataset.pinned = tab.pinned; // 固定タブかどうかを記録
    // リスト要素自体のドラッグで並び替え/移動を行う（固定タブはドラッグ不可）
    tabItem.draggable = !tab.pinned;
    if (!tab.pinned) {
      tabItem.addEventListener("dragstart", (e) => {
        // 子要素のボタン操作（×/追加）はドラッグ開始にしない
        const target = e.target;
        if (target && target.closest && target.closest("button")) {
          e.preventDefault();
          return;
        }

        if (!selectedTabIds.has(tab.id)) {
          selectedTabIds.clear();
          selectionAnchorId = tab.id;
          updateTabSelection(tabListElement);
        }
        draggedTabIds = selectedTabIds.has(tab.id)
          ? tabs.filter((item) => selectedTabIds.has(item.id) && !item.pinned).map((item) => item.id)
          : [tab.id];
        draggedElement = tabItem;
        tabItem.classList.add("dragging");
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", tab.id);
      });

      tabItem.addEventListener("dragend", () => {
        tabItem.classList.remove("dragging");
        draggedElement = null;
        draggedTabIds = [];
        // すべてのドラッグオーバー表示をクリア
        document.querySelectorAll(".tab-item").forEach((item) => {
          item.classList.remove("drag-over-top", "drag-over-bottom");
        });
      });
    }

    // ファビコンの作成
    if (tab.favIconUrl) {
      const favicon = document.createElement("img");
      favicon.className = "tab-favicon";
      favicon.src = tab.favIconUrl;
      favicon.onerror = function () {
        // ファビコンの読み込みに失敗した場合、プレースホルダーに置き換え
        const placeholder = document.createElement("div");
        placeholder.className = "tab-favicon tab-favicon-placeholder";
        this.parentNode.replaceChild(placeholder, this);
      };
      tabItem.appendChild(favicon);
    } else {
      // ファビコンがない場合はプレースホルダー
      const placeholder = document.createElement("div");
      placeholder.className = "tab-favicon tab-favicon-placeholder";
      tabItem.appendChild(placeholder);
    }

    // タイトルの作成
    const title = document.createElement("div");
    title.className = "tab-title";
    const noTitle = chrome.i18n.getMessage("noTitle");
    title.textContent = tab.title || noTitle;
    title.title = tab.title || noTitle;
    tabItem.appendChild(title);

    // 新規タブ作成ボタンの作成
    const addNewTabButton = document.createElement("button");
    addNewTabButton.className = "tab-add-new-button";
    addNewTabButton.textContent = "+";
    addNewTabButton.title = chrome.i18n.getMessage("addNewTabAfter");
    addNewTabButton.addEventListener("click", async (e) => {
      e.stopPropagation(); // タブのクリックイベントを防ぐ
      await createNewTabAfter(tab.id, tab.index);
    });
    tabItem.appendChild(addNewTabButton);

    // Index Tab追加ボタンの作成
    const addIndexTabButton = document.createElement("button");
    addIndexTabButton.className = "tab-add-index-button";
    // 横棒の下に下矢印がついたアイコン（拡張機能アイコンを90度回転）
    addIndexTabButton.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
        <line x1="2" y1="3" x2="12" y2="3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
        <path d="M 7 6 L 7 11 M 7 11 L 4.5 8.5 M 7 11 L 9.5 8.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      </svg>
    `;
    addIndexTabButton.title = chrome.i18n.getMessage("addIndexTabHere");
    addIndexTabButton.addEventListener("click", async (e) => {
      e.stopPropagation(); // タブのクリックイベントを防ぐ
      await addIndexTabAtPosition(tab.index);
    });
    tabItem.appendChild(addIndexTabButton);

    // 閉じるボタンの作成
    const closeButton = document.createElement("button");
    closeButton.className = "tab-close-button";
    closeButton.textContent = "×";
    closeButton.title = chrome.i18n.getMessage("closeTab");
    closeButton.addEventListener("click", async (e) => {
      e.stopPropagation(); // タブのクリックイベントを防ぐ
      await closeTab(tab.id);
    });
    tabItem.appendChild(closeButton);

    // クリックイベント
    tabItem.addEventListener("click", async (e) => {
      // 子要素のボタン操作（×/追加）は別ハンドラで処理
      const target = e.target;
      if (target && target.closest && target.closest("button")) return;
      if (e.shiftKey && !tab.pinned) {
        e.preventDefault();
        const activeTab = tabs.find((item) => item.active && !item.pinned);
        const anchorId = selectionAnchorId ?? activeTab?.id ?? tabs.find((item) => !item.pinned)?.id;
        const anchorIndex = tabs.findIndex((item) => item.id === anchorId);
        const start = Math.min(anchorIndex, index);
        const end = Math.max(anchorIndex, index);
        selectionAnchorId = anchorId;
        selectedTabIds = new Set(
          tabs.slice(start, end + 1).filter((item) => !item.pinned).map((item) => item.id)
        );
        updateTabSelection(tabListElement);
        return;
      }
      selectedTabIds.clear();
      selectionAnchorId = tab.pinned ? null : tab.id;
      updateTabSelection(tabListElement);
      await activateTab(tab.id);
    });

    // マウス中央クリック（ホイールクリック）でタブを閉じる
    tabItem.addEventListener("auxclick", async (e) => {
      // 中央クリックのみ
      if (e.button !== 1) return;

      // 子要素のボタン操作は優先（×/追加ボタン等）
      const target = e.target;
      if (target && target.closest && target.closest("button")) return;

      e.preventDefault();
      e.stopPropagation();
      await closeTab(tab.id);
    });

    // 固定タブでない場合のみドロップを受け入れる
    if (!tab.pinned) {
      tabItem.addEventListener("dragover", (e) => {
        e.preventDefault();
        if (draggedElement && !draggedTabIds.includes(tab.id)) {
          // ドラッグされているタブが固定タブかどうかをチェック
          const draggedPinned = draggedElement.dataset.pinned === "true";
          // 固定タブは固定タブでない場所にドロップできない
          if (draggedPinned) {
            e.dataTransfer.dropEffect = "none";
            return;
          }

          const bounding = tabItem.getBoundingClientRect();
          const offset = e.clientY - bounding.top;
          if (offset > bounding.height / 2) {
            tabItem.classList.add("drag-over-bottom");
            tabItem.classList.remove("drag-over-top");
          } else {
            tabItem.classList.add("drag-over-top");
            tabItem.classList.remove("drag-over-bottom");
          }
        }
      });

      tabItem.addEventListener("dragleave", () => {
        tabItem.classList.remove("drag-over-top", "drag-over-bottom");
      });

      tabItem.addEventListener("drop", async (e) => {
        e.preventDefault();
        tabItem.classList.remove("drag-over-top", "drag-over-bottom");

        if (draggedElement && !draggedTabIds.includes(tab.id)) {
          const targetTabId = parseInt(tabItem.dataset.tabId);
          const tabIds = draggedTabIds.slice();
          try {
            const allTabs = await queryAllTabsForContext();
            const targetTab = allTabs.find((t) => t.id === targetTabId);
            if (!targetTab || targetTab.pinned) return;
            const bounding = tabItem.getBoundingClientRect();
            const offset = e.clientY - bounding.top;
            const insertIndex = targetTab.index + (offset > bounding.height / 2 ? 1 : 0);
            await moveTabsBeforeIndex(allTabs, tabIds, insertIndex);
          } catch (error) {
            console.error("タブの移動に失敗しました:", error);
          }
        }
      });
    }

    tabListElement.appendChild(tabItem);
  });
}

function setupTabSearch() {
  const search = document.getElementById("tabSearch");
  if (!search) return;

  search.addEventListener("input", () => scheduleUpdateTabList(0));
  const narrowScreen = window.matchMedia("(max-width: 500px)");
  narrowScreen.addEventListener("change", (event) => {
    if (event.matches && search.value) {
      search.value = "";
      scheduleUpdateTabList(0);
    }
  });
}

// タブリストを更新する関数
async function updateTabList() {
  const tabs = await getRightTabs();
  displayTabs(tabs);
}

async function scrollActiveTabItemIntoViewIfNeeded() {
  // 要求: サイドパネル表示時に、アクティブタブ変更で対象要素を画面内に収める
  // -> onActivated から呼ばれる前提。DOM反映直後に実行し、見切れている場合のみスクロールする。
  const tabListElement = document.getElementById("tabList");
  if (!tabListElement) return;

  // レイアウト確定を待つ（displayTabs直後はrectが安定しないことがある）
  await new Promise((resolve) => requestAnimationFrame(resolve));

  if (isUserInteracting()) return;

  const activeEl = tabListElement.querySelector(".tab-item.active-tab");
  if (!activeEl) return;

  const containerRect = tabListElement.getBoundingClientRect();
  const activeRect = activeEl.getBoundingClientRect();
  const fullyVisible =
    activeRect.top >= containerRect.top && activeRect.bottom <= containerRect.bottom;

  if (fullyVisible) return;

  try {
    activeEl.scrollIntoView({ block: "nearest", inline: "nearest" });
  } catch {
    // 古い実装向けフォールバック
    try {
      activeEl.scrollIntoView();
    } catch {
      // ignore
    }
  }
}

let scheduledTabListUpdateTimer = null;
function scheduleUpdateTabList(delayMs = 50) {
  if (scheduledTabListUpdateTimer) {
    clearTimeout(scheduledTabListUpdateTimer);
  }

  // 操作中なら呼び出し時点で一律延期する
  if (isUserInteracting()) {
    deferredTabListUpdate = true;
    requestFlushDeferredRenders();
    return;
  }

  scheduledTabListUpdateTimer = setTimeout(() => {
    scheduledTabListUpdateTimer = null;

    // 実行時点で操作中なら、終了後にまとめて再実行する
    if (isUserInteracting()) {
      deferredTabListUpdate = true;
      requestFlushDeferredRenders();
      return;
    }

    updateTabList()
      .catch((error) => {
        console.error("タブの更新に失敗しました:", error);
      })
      .finally(() => {
        settlePendingTabListUpdates();
      });
  }, delayMs);
}

// タブの変更を監視
let lastIndexTabId = null; // サイドパネル用：前回のIndex Tab IDを記憶

function setupTabListeners() {
  // タブが作成されたとき
  chrome.tabs.onCreated.addListener(async (tab) => {
    if (!(await shouldHandleEventForWindow(tab.windowId))) return;
    scheduleUpdateTabList();
  });

  // タブが削除されたとき
  chrome.tabs.onRemoved.addListener(async (tabId, removeInfo) => {
    if (!(await shouldHandleEventForWindow(removeInfo.windowId))) return;
    scheduleUpdateTabList();
  });

  // タブが更新されたとき（タイトルやファビコンの変更）
  chrome.tabs.onUpdated.addListener(async (_tabId, _changeInfo, tab) => {
    if (!(await shouldHandleEventForWindow(tab.windowId))) return;
    if (await isSidePanelContext()) {
      await syncIndexTabUiFromTabUpdate(tab);
    }
    scheduleUpdateTabList();
  });

  // タブが移動されたとき
  chrome.tabs.onMoved.addListener(async (_tabId, moveInfo) => {
    if (!(await shouldHandleEventForWindow(moveInfo.windowId))) return;
    scheduleUpdateTabList();
  });

  // タブがアタッチ/デタッチされたとき（ウィンドウ間の移動）
  chrome.tabs.onAttached.addListener(async (_tabId, attachInfo) => {
    if (!(await shouldHandleEventForWindow(attachInfo.newWindowId))) return;
    scheduleUpdateTabList();
  });

  chrome.tabs.onDetached.addListener(async (_tabId, detachInfo) => {
    if (!(await shouldHandleEventForWindow(detachInfo.oldWindowId))) return;
    scheduleUpdateTabList();
  });

  // タブが置き換えられたとき
  chrome.tabs.onReplaced.addListener(async (addedTabId) => {
    // replaced は windowId を直接持たないため、追加側のタブから判定
    try {
      const addedTab = await chrome.tabs.get(addedTabId);
      if (!(await shouldHandleEventForWindow(addedTab.windowId))) return;
    } catch {
      // タブ情報が取れない場合は従来挙動
    }
    scheduleUpdateTabList();
  });

  // タブがアクティブになったとき
  chrome.tabs.onActivated.addListener(async (activeInfo) => {
    if (!(await shouldHandleEventForWindow(activeInfo.windowId))) return;
    // サイドパネルかどうかを判定（getCurrent()がnullならサイドパネル）
    if (await isSidePanelContext()) {
      if (selectedTabIds.size === 0) selectionAnchorId = activeInfo.tabId;
      // サイドパネルの場合は、getCurrentIndexTab()が変わったかチェック
      const currentIndexTab = await getCurrentIndexTab();
      const currentIndexTabId = currentIndexTab ? currentIndexTab.id : null;

      // Index Tabが変わった場合は全体を更新
      if (lastIndexTabId !== currentIndexTabId) {
        lastIndexTabId = currentIndexTabId;
        // カラー、タイトル、Index Tabバーも更新
        loadColor().then((savedColor) => {
          applyColorUIIfChanged(savedColor);
        });
        loadTitle().then((savedTitle) => {
          applyTitleUIIfChanged(savedTitle);
        });
        scheduleUpdateIndexTabBar();
      }
      // アクティブタブのハイライト表示のため、常にタブリストは更新
      await requestUpdateTabListNow();

      // アクティブタブが変わったら、その要素が見切れていれば画面内に収める
      await scrollActiveTabItemIntoViewIfNeeded();
    } else {
      // Index Tabページの場合
      scheduleUpdateTabList(0);
    }
  });
}

// ページがフォーカスされたときの処理
function setupWindowListeners() {
  window.addEventListener("focus", async () => {
    // サイドパネルでは「初回クリック＝フォーカス取得」になりやすく、
    // focus直後の再描画で mousedown〜mouseup 間に要素が差し替わると click が失われる。
    // またドラッグ中に再描画されるとD&Dが破綻するため、サイドパネル時は focus 起点の更新を行わない。
    if (await isSidePanelContext()) return;

    scheduleUpdateTabList(0);
    scheduleUpdateIndexTabBar(0);
  });
}

// 指定された位置にIndex Tabを追加する関数
async function addIndexTabAtPosition(targetTabIndex, windowId, pinned = false) {
  try {
    // 現在のタブ情報を取得
    const thisTab = await getCurrentTab();
    if (!thisTab) return;

    // ターゲットタブの直前に挿入
    const insertIndex = targetTabIndex;

    const defaultTitle = chrome.i18n.getMessage("defaultTabTitle") || "Index Tab";
    const newColor = await getNextIndexTabColor();

    const newTab = await chrome.tabs.create({
      url: buildIndexTabUrl(null, { color: newColor, title: defaultTitle }),
      index: insertIndex,
      windowId: windowId ?? thisTab.windowId,
      pinned,
      active: false, // 一旦非アクティブで作成
    });

    // 新しく作成したタブをアクティブにする
    if (newTab && newTab.id) {
      await chrome.tabs.update(newTab.id, { active: true });
    }

    // タブ作成が完全に反映されるまで少し待つ
    await new Promise((resolve) => setTimeout(resolve, 100));

    // キャッシュをクリアして強制的に更新
    lastIndexTabsState = null;
    await requestUpdateIndexTabBarNow();
  } catch (error) {
    console.error("Index Tabの追加に失敗しました:", error);
  }
}

// ページ読み込み時の処理
document.addEventListener("DOMContentLoaded", async () => {
  // サイドパネルの場合は windowId を固定しておく（他ウィンドウ操作で lastFocused が変わっても影響しない）
  await getIsSidePanelContextCached();
  if (cachedIsSidePanelContext) {
    await ensureBoundWindowIdForSidePanel();
  }

  await loadThemeSetting();
  if (typeof window.matchMedia === "function") {
    const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemThemeChange = () => {
      if (themeSetting === "system") applyTheme("system");
    };
    if (typeof systemTheme.addEventListener === "function") {
      systemTheme.addEventListener("change", handleSystemThemeChange);
    } else if (typeof systemTheme.addListener === "function") {
      systemTheme.addListener(handleSystemThemeChange);
    }
  }

  // 設定を事前に読み込む（ホイール動作など）
  await loadTabListWheelBehaviorSetting();
  try {
    const contextMenuSetting = await chrome.storage.local.get(CUSTOM_CONTEXT_MENU_KEY);
    customContextMenu = contextMenuSetting[CUSTOM_CONTEXT_MENU_KEY] || "enabled";
  } catch (error) {
    customContextMenu = "disabled";
    console.error("コンテクストメニュー設定の読み込みに失敗しました:", error);
  }

  // 他コンテキストで変更された場合も追従
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;
    const wheelChange = changes[TAB_LIST_WHEEL_BEHAVIOR_KEY];
    if (wheelChange) {
      tabListWheelBehavior = wheelChange.newValue || TAB_LIST_WHEEL_BEHAVIOR_DEFAULT;
    }
    const menuChange = changes[CUSTOM_CONTEXT_MENU_KEY];
    if (menuChange) {
      customContextMenu = menuChange.newValue || "enabled";
      if (customContextMenu === "disabled") {
        const menu = document.getElementById("tabContextMenu");
        if (menu) menu.hidden = true;
      }
    }
    const themeChange = changes[THEME_KEY];
    if (themeChange) {
      applyTheme(themeChange.newValue || THEME_DEFAULT);
      const themeSelect = document.getElementById("theme");
      if (themeSelect) themeSelect.value = themeSetting;
    }
  });

  // i18n初期化
  initI18n();

  // カラーピッカードロップダウンのセットアップ
  setupColorPickerDropdown();

  setupTabSearch();

  // tabListの下側余白ダブルクリックで末尾に新規タブを追加
  setupAddNewTabOnTabListBlankDblClick();
  setupTabContextMenu();

  // サイドパネル: タブリスト上のホイール上下で前後タブへ切替
  setupWheelTabSwitchOnTabList();

  // タイトル編集機能のセットアップ
  setupTitleEditor();

  // メニュードロップダウンのセットアップ
  setupMenuDropdown();

  // 設定ポップアップのセットアップ
  setupSettingsPopup();

  // ナビゲーション機能のセットアップ
  setupIndexNavigation();

  // クリック/ドラッグ中の再描画を延期するガード
  setupUserInteractionGuards();

  // 初期表示
  await requestUpdateTabListNow();

  // タブの変更を監視開始
  setupTabListeners();

  // ウィンドウのフォーカスを監視開始
  setupWindowListeners();
});
