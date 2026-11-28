# CJKTextLayout-for-Affinity

CJK組版のためのAffinityデスクトップ版スクリプト集です。CJK文字と欧文・数字の字間、句読点の幅、文字セット別のフォント指定を補助します。

- 対象：Affinity by Canva デスクトップ版、Scripting API 3.3.x
- 対応 OS：macOS／Windows
- ライセンス：MIT

## プロジェクト構成

```text
.
├── Affinity_CJK_Typography_Toolkit.js  # CJK/欧文境界と隣接句読点のTracking
├── PunctuationStyles.js                # 全角式・開明式・半角式の句読点幅
├── CompositeFont.js                    # 段落スタイル別の文字セットフォント指定
├── LICENSE
├── README.md                           # 中国語の入口
└── docs/
    ├── SCRIPT_LIBRARY.md               # スクリプト一覧・バージョン・動作説明
    ├── README.en.md                    # English documentation
    └── README.ja.md                    # 日本語ドキュメント
```

各JavaScriptファイルはAffinityのスクリプトブラウザーから個別に実行できる単独スクリプトとして、リポジトリ直下に配置しています。ビルドや外部パッケージのインストールは不要です。機能、対象文字、制限、診断情報は[スクリプトライブラリガイド](SCRIPT_LIBRARY.md)を参照してください。

## スクリプト

| スクリプト | バージョン | 機能 |
| --- | ---: | --- |
| [`Affinity_CJK_Typography_Toolkit.js`](../Affinity_CJK_Typography_Toolkit.js) | 0.8.5 | CJKとASCII英数字の境界のTrackingを調整し、隣接する中日韓句読点を圧縮します。 |
| [`PunctuationStyles.js`](../PunctuationStyles.js) | 0.1.1 | 全角式・開明式・半角式の句読点スタイルを適用します。 |
| [`CompositeFont.js`](../CompositeFont.js) | 0.1.0 | 段落スタイルを基準に、CJK・欧文/数字・句読点へ個別のフォントを指定します。 |

## 導入と実行

1. 必要な `.js` ファイルをダウンロードし、Affinityから参照できる場所へ置きます。
2. Affinityデスクトップ版で対象ドキュメントを開き、スクリプトブラウザーから実行します。
3. 各スクリプトのダイアログで範囲や設定を選び、結果を確認します。

Node.js用のコマンドラインツールではありません。`npm install`やバンドルは不要です。Composite Fontで指定するフォントは事前にシステムへインストールしてください。書式変更はAffinityの取り消し操作で戻せます。

## 現行スクリプトの動作

- **CJK Regex Tracking 0.8.5**：文字を実際に選択している場合は選択範囲を処理し、それ以外はページと参照可能なマスターページをスキャンします。書き込み前に読み取り専用スキャンと確認を行います。
- **CJK Punctuation Width 0.1.1**：文字選択またはドキュメント全体を対象に、全角式・開明式・半角式を選択できます。左側に余白がある括弧類や隣接する句末点号のオプションもあります。
- **Composite Font 0.1.0**：段落スタイルまたは全スタイルを対象にフォントを適用します。フォント未選択の文字セットは変更せず、既存のウェイト/イタリックをできるだけ保つ設定があります。

マスターページへのアクセス、ノードの編集可否などはAffinity SDKとドキュメント構造に依存します。実行後はコンソール診断と組版結果を確認してください。

## ドキュメント

- [スクリプトライブラリガイド](SCRIPT_LIBRARY.md)
- [中文说明](../README.md)
- [English documentation](README.en.md)

## ライセンス

MIT License。詳細は [`LICENSE`](../LICENSE) を参照してください。
