# Index Tab - Chrome Extension

## プロジェクト概要

Index Tabは、ブラウザのタブをゆるく整理・管理するためのChrome拡張機能です。複数のIndex Tabページを作成して、タブをグループ化し視覚的に管理できます。各Index Tabページは、そのページより右側にあるタブを一覧表示します。

## 技術スタック

- **Chrome Extension Manifest V3**
- **JavaScript** (ES6+, async/await)
- **Chrome APIs**: `chrome.tabs`, `chrome.storage.local`, `chrome.i18n`, `chrome.commands`
- **CSS3**: Flexbox, transitions, pseudo-elements
- **i18n**: 日本語・英語対応

## ファイル構成

### コアファイル

- **manifest.json**: 拡張機能の設定ファイル
  - 権限: `tabs`, `storage`
  - コマンド定義（ショートカットキー）
  - i18n対応（default_locale: "en"）

- **background.js**: バックグラウンドサービスワーカー
  - 拡張機能アイコンクリック処理
  - ショートカットキーのコマンド処理
  - Index Tab作成、左右のIndex Tab移動機能

- **tabs.html**: Index Tabページのメインビュー
  - ヘッダー（タイトル入力、カラーピッカー、閉じるドロップダウン）
  - Index Tabバー（タブ数バッジ、ドラッグ&ドロップ並び替え）
  - タブリスト（ドラッグハンドル、新規タブボタン、Index Tab追加ボタン、閉じるボタン）

- **tabs.js**: メインロジック（約1100行）
  - タブの一覧取得・表示
  - ドラッグ&ドロップ処理（Index Tab間の移動、タブの並び替え）
  - カラー・タイトルの保存と読み込み
  - リアルタイム更新（タブイベント監視）
  - i18n初期化とメッセージ取得

- **tabs.css**: スタイルシート（約520行）
  - Chrome風のタブバーUI
  - ドラッグ表示用の視覚フィードバック（疑似要素）
  - ホバー時のボタン表示
  - ドロップダウンメニュー

### i18nファイル

- **_locales/ja/messages.json**: 日本語メッセージ
- **_locales/en/messages.json**: 英語メッセージ

### その他

- **icons/**: 拡張機能アイコン（16, 32, 48, 128px）
- **build.sh**: Chrome Web Store提出用ZIP作成スクリプト
- **BUILD.md**: ビルド手順ドキュメント

## 主な機能

### 1. Index Tab管理

- **作成**: 拡張機能アイコンクリックまたはショートカットで現在の位置にIndex Tab作成
- **カスタマイズ**: 8色から選択、タイトル編集（自動保存）
- **閉じる**: Index Tab単体、または配下のタブもまとめて閉じる
- **ナビゲーション**: 上部タブバーでIndex Tab間を切り替え

### 2. タブ操作

- **一覧表示**: Index Tabより右側のタブを表示
- **タブ数バッジ**: 各Index Tabが管理しているタブ数を表示
- **ドラッグ&ドロップ**: タブの並び替え、Index Tab間の移動
- **ボタン操作**:
  - 新規タブ作成（任意の位置）
  - Index Tab追加（任意の位置）
  - タブを閉じる

### 3. Index Tabバー

- **ドラッグ&ドロップ並び替え**: Index Tab自体をD&Dで並び替え（グループごと移動）
- **固定タブの扱い**: 固定タブはドラッグハンドル非表示、並び替え不可
- **視覚的フィードバック**: ドラッグ中に挿入位置を青線で表示

### 4. ショートカットキー

- **Index Tab作成**: 現在の位置に新しいIndex Tabを作成
- **左のIndex Tabに移動**: 現在位置より左の最も近いIndex Tabに移動
- **右のIndex Tabに移動**: 現在位置より右の最も近いIndex Tabに移動

（ショートカットキーは`chrome://extensions/shortcuts`で設定）

## 重要な実装パターン

### ストレージ

```javascript
// 保存キー
`tabColor_${tabId}` // カラー設定
`tabTitle_${tabId}` // タイトル設定

// デフォルト値
DEFAULT_COLOR = "#4285f4"
defaultTabTitle = chrome.i18n.getMessage('defaultTabTitle') || 'Index Tab'
```

### タブの範囲判定

- 各Index Tabは、自分より右で次のIndex Tabまでのタブを表示
- 次のIndex Tabがない場合は、ウィンドウの最後まで表示

### i18n対応

```javascript
// HTML要素
<element data-i18n="messageKey">
<element data-i18n-title="messageKey">
<element data-i18n-placeholder="messageKey">

// JavaScript
chrome.i18n.getMessage('messageKey') || 'fallback value'
```

### ドラッグ&ドロップ

- **Index Tab並び替え**: 疑似要素（::before/::after）で青線表示
- **通常タブドロップ**: タブ全体をハイライト表示
- **視覚フィードバック**: `.dragging`クラスで判別

### リアルタイム更新

```javascript
// 監視イベント
chrome.tabs.onCreated
chrome.tabs.onRemoved
chrome.tabs.onMoved
chrome.tabs.onUpdated
chrome.tabs.onActivated
chrome.storage.onChanged
chrome.windows.onFocusChanged
```

## 開発時の注意点

1. **タブID取得**: `chrome.tabs.getCurrent()`を使用（`active: true`クエリは非アクティブなIndex Tabで失敗する）

2. **Index Tab判定**: `tab.url === chrome.runtime.getURL("tabs.html")`

3. **タブ移動のインデックス計算**: ドラッグ元とドロップ先の位置関係を考慮
   ```javascript
   const targetIndex = draggedTab.index < targetTab.index
     ? targetTab.index
     : targetTab.index + 1;
   ```

4. **固定タブ**: `tab.pinned`プロパティで判定、ドラッグハンドルを非表示に

5. **キャッシュ**: `lastIndexTabsState`で重複更新を防止

6. **i18nフォールバック**: すべてのメッセージ取得に`|| 'fallback'`を追加

7. **クリーンアップ**: タブ削除時にストレージからカラー・タイトルを削除

## ビルド

```bash
./build.sh
```

`dist/index-tab.zip`が生成されます（Chrome Web Store提出用）。

## Gitコミットの粒度

- 変更は目的ごとに分け、レビューと検証がしやすい、小さく一貫した単位でコミットしてください。
- 互いに独立した機能・UI調整・保守作業は、同じ作業中でも別コミットにしてください。
- 振る舞いを変えるコードと、その振る舞いを検証するテストは、可能なら同じコミットに含めてください。
- コミット前に対象差分を確認し、無関係な変更や生成物、ローカル設定を含めないでください。
- 変更に関係するテストを実行し、既存のコミットメッセージの書式に合わせて簡潔に要約してください。

## TaskDeck

TaskDeckは、タスクに紐づく投稿として開発活動、発見、判断、進捗を記録するタスク管理・作業ログアプリケーションです。

このプロジェクトはTaskDeckのタスクに紐づいています。TaskDeck CLIを使って作業履歴を記録してください。

### 作業ログ

- 意味のある作業を終えたら、作業内容と結果を記録してください。
- 投稿は原則として短い1〜2文とし、作業内容と結果を中心に記録してください。
- 重要な発見・判断・テスト結果・未解決事項は必要な場合だけ簡潔に添え、詳細な報告や網羅的な列挙は避けてください。
- ごく些細な操作や変更は投稿しないでください。
- 作業途中でも重要な進捗は記録してください。
- 未完了の作業や未検証のテストを完了したと記録しないでください。
- すべての`taskdeck post`コマンドで、必ず`--author`に利用中のコーディングツール名を指定してください。GitHub Copilotでは`Copilot`、Claude Codeでは`Claude Code`とし、モデル名や連携方法は使わないでください。進捗投稿や`--stdin`を使う場合も省略しないでください。
- コマンドを実行する直前に、実行するコマンド全体に正しいツール名を指定した`--author`が含まれていることを確認してください。含まれていない場合は実行せず、修正してください。`taskdeck post "..."`の形式では実行しないでください。

### CLIの使い方

投稿するには、必要に応じて`Copilot`を利用中のツール名に置き換えてください：

```sh
taskdeck post --author "Copilot" "作業内容の要約"
```

標準入力を使う場合も`--author`を含めてください。

```sh
taskdeck post --author "Copilot" --stdin < summary.txt
```

このプロジェクトはTaskDeckのタスクに紐づいているため、タスクIDの指定は不要です。利用できるコマンドは`taskdeck --help`で確認できます。
投稿にはTaskDeckアプリの起動が必要です。投稿結果が不明な場合は、再送する前にタスクを確認してください。

TaskDeckへの投稿はGitコミットやプロジェクトのドキュメントを補完するものであり、それらの代わりにはなりません。秘密情報や認証情報は投稿しないでください。
