# CJKTextLayout-for-Affinity

Affinity desktop scripts for improving CJK layout between Chinese/Japanese/Korean text, Latin text and digits, and punctuation.

- Current versions: `0.8.5` (CJK Regex Tracking) / `0.1.0` (Composite Font)
- Target: Affinity by Canva desktop, Scripting API 3.3.x
- Platforms: macOS / Windows
- License: MIT

## Scripts

| Script | Purpose |
| --- | --- |
| [`Affinity_CJK_Typography_Toolkit.js`](../Affinity_CJK_Typography_Toolkit.js) | Finds CJK–Latin boundaries and adjacent punctuation, then sets character spacing (Tracking). It performs a read-only preview and asks for confirmation before writing. |
| [`CompositeFont.js`](../CompositeFont.js) | Applies separate fonts to CJK text, Latin text/digits, and CJK punctuation, filtered by paragraph style. |

## Installation and usage

1. Download or copy the scripts into a location available to Affinity.
2. Open the target document in Affinity.
3. Open the scripting panel and run the required script.
4. Review the preview or confirmation dialog, then confirm or cancel.

The scripts do not install fonts. Fonts selected in the Composite Font dialog must already be installed on the system.

## CJK Regex Tracking

Version: `0.8.5`

The script searches character positions with regular expressions and sets the `CharacterSpacing` glyph attribute. It does not rewrite document text.

### Scope

| Current state | Processed range |
| --- | --- |
| Text characters are actually selected | Only the selected characters |
| Nothing is selected, a text frame is selected, or the caret is inside a text frame | All readable text objects on pages and accessible master pages |

When text is selected, the script reads one character beyond the end of the selection as regex context. It does not modify characters outside the selection.

### Tracking rules

Values are expressed in em: `1.0` equals `1000‰`, or one full-width em.

| Rule | Value |
| --- | ---: |
| CJK–Latin spacing | `0.250` (`250‰`, `0.25 em`) |
| Adjacent punctuation compression | `-0.5` (`-500‰`, `-0.5 em`) |

Both values are configurable at the top of the script:

```js
const TRACKING = {
  cjkLatin: 0.250,
  punctuation: -0.5,
};
```

### Matches

CJK characters followed by ASCII letters or digits:

```regex
[ぁ-ゖァ-ー\x{32FF}㍻-㍾\x{3400}-\x{4DBF}\x{4E00}-\x{9FFF}\x{F900}-\x{FAFF}](?=[0-9A-Za-z])
```

ASCII letters or digits followed by CJK characters:

```regex
[0-9A-Za-z](?=[ぁ-ゖァ-ー\x{3400}-\x{4DBF}\x{4E00}-\x{9FFF}\x{F900}-\x{FAFF}])
```

The implementation uses JavaScript/Script Workspace-compatible character-range syntax equivalent to these rules.

Dots followed by CJK punctuation are compressed: dot punctuation is `、。，．；：？！`. Closing quotes or brackets followed by a dot, such as `”，`, `”。`, or `」。`, are also compressed.

Opening quotes and opening brackets are not compressed. Their visual blank space is mainly on the left, so shrinking it can pull glyphs into their own ink or toward the following character.

| Text | Character compressed |
| --- | --- |
| `，”` | `，` |
| `”，` | `”` |
| `”，“` | `”` and `，` |
| `。”` | `。` |
| `」。` | `」` |

### Confirmation and writing

Before modifying the document, the script performs a read-only scan:

1. Reports pending characters and per-rule totals.
2. Exits without modification if every match already has the target Tracking or there are no matches.
3. Groups targets by node and spread after confirmation.
4. Reads Tracking again after writing to verify it was applied.
5. Reports failures and retries alternative text nodes where possible.

The script can be undone through Affinity's Undo command.

Affinity can report a larger `Story.getLength()` than the text returned by `Story.getText()`, commonly because of a trailing paragraph marker. The script finds the first unreadable offset and limits processing to that readable range.

Formatting commands outside the current spread may silently fail. The script changes the current spread to the target spread, writes the format, and attempts to restore the original spread.

A master-page instance and its master source can share the same Story. The script tries to route write operations to the master-source text node and reports routed and unmatched master instances.

## Composite Font

Version: `0.1.0`

This script filters text by paragraph style and applies three character-set choices:

| Character set | Included characters |
| --- | --- |
| CJK text | Hiragana, Katakana, common CJK Unified Ideographs, and compatible characters |
| Latin and digits | `0-9A-Za-z` |
| CJK punctuation | Common dots, quotes, brackets, dashes, ellipsis, and related symbols |

Default rules:

```js
const CHARSET_RULES = [
  {
    key: 'cjk',
    label: '中文 / CJK 文字',
    regex: /[\u3040-\u309F\u30A0-\u30FF\u32FF\u337B-\u337E\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]+/gu,
  },
  {
    key: 'latin',
    label: 'West and digits',
    regex: /[0-9A-Za-z]+/gu,
  },
  {
    key: 'punct',
    label: 'CJK punctuation',
    regex: /[、。，．；：？！‘“〝（［｛〈《「『【〔〖〘〚”’〞〟）］｝〉》」』】〕〗〙〛—…～·]+/gu,
  },
];
```

### Usage

1. If the caret or selection is inside a paragraph, the script suggests that paragraph style.
2. Select a target style or `[All paragraph styles]`.
3. Select a font for one or more character sets. An empty choice is not modified.
4. Choose whether to change only the font family.

With `Preserve weight and style` enabled, the script prefers a Family Name delta and retains the existing weight/style where possible. When disabled, it uses the selected font's PostScript name to apply the exact font face.

The script scans pages and accessible master pages, collects consecutive matches into `StoryRange` objects, and formats each character set separately.

### Limits

- The script does not monitor new text input in real time. Run it again after adding text.
- A font choice formats existing text only.
- Page/master routing and editable-node behavior depend on the Affinity SDK and document structure.
- Formatting can be undone, but the script does not save selections or create automated tasks.

## Console diagnostics

Both scripts write status to the Affinity scripting console:

- CJK Tracking: scope, matches, already-correct values, successes, failures, master routing, and exceptions.
- Composite Font: target paragraph style and number of formatted segments per character set.

## License

MIT License. See [`LICENSE`](../LICENSE).