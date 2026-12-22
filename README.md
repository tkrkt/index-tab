# Index Tab

![img](./assets/screenshot.png)

[Chrome Web Store](https://chromewebstore.google.com/detail/index-tab/dneggdglpefjpkagkekhgjkanallhagk)

Create index tabs to organize your tabs

## Overview

Index Tab is a Chrome extension that helps you casually organize and manage your browser tabs.
You can easily group tabs and manage them visually.

## Key Features

- Create index pages - Display a list of tabs to the right of each index tab
- Search child tabs by title or URL in wide layouts; the search is hidden and cleared in narrow layouts.
- When the custom context menu is enabled, right-click a browser tab and choose "Add Index Tab" to insert one immediately to its left (Chrome 150+); the new index is pinned if the selected tab is pinned
- Right-click a tab in the list or the space below it for tab actions and reopening closed tabs. The custom context menu setting applies in both the side panel and a regular Index Tab page; disabling it uses the browser menu and hides the browser-tab "Add Index Tab" item. The `sessions` permission is used to find and reopen recently closed tabs.
- Right-click an index in the Index Tab bar to manage that index and its tabs using the custom menu.
- Quick switching via tab bar - Switch between indexes from the tab bar at the top of the index tab
- Drag & drop reordering - Rearrange tabs and move them between indexes with D&D
- Shift-click to select a range from the last clicked tab (or the active or first listed tab), then drag it together; pinned tabs cannot be moved
- Index tab group operations - Reorder tabs under an index all together
- Choose a light or dark theme, or follow the system theme (the default) in Settings.
- Index tabs are restored after an extension update or reload from a locally saved snapshot. The snapshot becomes available after this version has been running; incognito tabs are not saved.

---

# Index Tab

タブを整理するためのインデックスタブを作成

## 概要

Index Tabは、ブラウザのタブをゆるく整理・管理できるChrome拡張機能です。
タブを簡単にグループ化し、視覚的に管理できます。

## 主な機能

- インデックスページを作成 - インデックスタブの右にあるタブの一覧を表示
- 画面が広いときは、配下のタブをタイトルやURLで検索できます。画面が狭いときは検索欄を非表示にし、検索条件を解除します
- 独自メニューが有効なとき、ブラウザーのタブ右クリックメニューから「Index Tabを追加」を選ぶと、そのタブのすぐ左に作成（Chrome 150以降、対象が固定タブの場合は新しいIndex Tabも固定）
- タブ一覧や下の余白を右クリックしてタブ操作や閉じたタブの復元が可能。独自メニュー設定はサイドパネルと通常のIndex Tabページの両方に適用され、オフにするとブラウザ標準メニューを使い、ブラウザーのタブ右クリックメニューの「Index Tabを追加」項目も非表示になります。`sessions`権限は最近閉じたタブの検索と復元に使用します
- Index Tabバーのインデックスを右クリックすると、独自メニューからそのインデックスと配下タブを操作できます
- タブバーで素早く切り替え - インデックスタブ上部のタブバーから各インデックスに切り替え
- ドラッグ&ドロップで並び替え - D&Dでタブの並び替え、インデックス間の移動
- Shiftクリックで直前にクリックしたタブ（なければアクティブなタブ、さらにない場合は一覧の先頭）から範囲選択し、まとめてドラッグ。固定タブは移動できません
- インデックスタブグループ操作 - 配下のタブをまとめて並び替え
- 設定でライト・ダーク、またはシステム設定に合わせるテーマ（初期設定）を選択
- 拡張機能の更新・再読み込み後、ローカルに保存した状態からインデックスタブを復旧。このバージョンの実行開始後に保存された状態が対象で、シークレットタブは保存されません

## Development / 開発

Tests require Node.js 20 or later and use Node's built-in test runner; no package installation is needed.

```sh
npm test
```

