# CJKTextLayout-for-Affinity

Affinity desktop scripts for CJK typography: CJK–Latin spacing, punctuation width, and per-character-set font assignment.

- Target: Affinity by Canva desktop, Scripting API 3.3.x
- Platforms: macOS / Windows
- License: MIT

## Project structure

```text
.
├── Affinity_CJK_Typography_Toolkit.js  # CJK/Latin boundary and adjacent punctuation tracking
├── PunctuationStyles.js                # Full-width, Kaiming, and half-width punctuation
├── CompositeFont.js                    # Font assignment by paragraph style and character set
├── LICENSE
├── README.md                           # Chinese entry point
└── docs/
    ├── SCRIPT_LIBRARY.md               # Central catalog, versions, and behavior notes
    ├── README.en.md                    # English documentation
    └── README.ja.md                    # Japanese documentation
```

The JavaScript files remain standalone entry points in the repository root so they can be downloaded and run individually from Affinity's script browser. No build step or external package installation is required. See the [script library guide](SCRIPT_LIBRARY.md) for the full catalog, matching behavior, limitations, and diagnostics.

## Scripts

| Script | Version | Purpose |
| --- | ---: | --- |
| [`Affinity_CJK_Typography_Toolkit.js`](../Affinity_CJK_Typography_Toolkit.js) | 0.8.5 | Adjusts Tracking at CJK/ASCII boundaries and compresses adjacent CJK punctuation. |
| [`PunctuationStyles.js`](../PunctuationStyles.js) | 0.1.1 | Applies full-width, Kaiming, or half-width CJK punctuation styling. |
| [`CompositeFont.js`](../CompositeFont.js) | 0.1.0 | Assigns separate fonts to CJK, Latin/digits, and punctuation, optionally filtered by paragraph style. |

## Installation and usage

1. Download the required `.js` file to a location available to Affinity.
2. Open the target document in Affinity desktop and run the script from its script browser.
3. Follow that script's dialog and review the resulting layout.

These are Affinity scripting-environment scripts, not Node.js command-line tools. No `npm install` or bundling is needed. Fonts selected in Composite Font must already be installed on the system. Formatting changes can be reverted with Affinity's Undo command.

## Current behavior at a glance

- **CJK Regex Tracking 0.8.5** processes an actual text selection when present; otherwise it scans page text and accessible master-page text. It performs a read-only scan and asks for confirmation before writing.
- **CJK Punctuation Width 0.1.1** processes a text selection or the whole document and offers full-width, Kaiming, and half-width modes, plus options for opening punctuation and adjacent sentence-ending marks.
- **Composite Font 0.1.0** applies selected fonts by paragraph style or across all styles. Character sets with no selected font are left unchanged; an option attempts to preserve existing weight and italic style.

Master-page access, node editability, and other results can depend on the Affinity SDK and document structure. Review the scripting console and the document after running a script.

## Documentation

- [Full script library guide](SCRIPT_LIBRARY.md)
- [中文说明](../README.md)
- [日本語ドキュメント](README.ja.md)

## License

MIT License. See [`LICENSE`](../LICENSE).
