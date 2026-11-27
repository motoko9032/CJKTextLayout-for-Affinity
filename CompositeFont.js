// Affinity Composite Font (by Paragraph Style)
// Version: 0.1.0
// Apply separate fonts to CJK, Latin/Digits, and CJK Punctuation within a
// selected Paragraph Style (or the whole document) via a Dialog UI.
// Target: Affinity by Canva desktop scripting API (SDK 3.3.3)
// License: MIT

'use strict';

const { Document } = require('/document.js');
const { DocumentCommand } = require('/commands.js');
const { Selection, TextSelection, SubSelectionType } = require('/selections.js');
const { StoryDelta } = require('/storydelta.js');
const { NodeChildType, NodeChildrenOnly } = require('/nodes.js');
const { Dialog, DialogResult } = require('/dialog.js');
const {
  StoryRange,
  ParagraphAttStringType,
  StoryDeltaApi,
} = require('affinity:story');
const { FontField, FontApi } = require('affinity:fonts');

const VERSION = '0.1.0';

// 字符集正则：可根据需要微调
const CHARSET_RULES = [
  {
    key: 'cjk',
    label: '中文 / CJK 文字',
    regex: /[\u3040-\u309F\u30A0-\u30FF\u32FF\u337B-\u337E\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]+/gu,
  },
  {
    key: 'latin',
    label: '西文与数字',
    regex: /[0-9A-Za-z]+/gu,
  },
  {
    key: 'punct',
    label: '中日韩标点',
    regex: /[、。，．；：？！‘“〝（［｛〈《「『【〔〖〘〚”’〞〟）］｝〉》」』】〕〗〙〛—…～·]+/gu,
  },
];

function errorMessage(error) {
  return String(error && error.message ? error.message : error);
}

function storyIdentity(story) {
  return story && story.handle !== undefined ? story.handle : story;
}

function nodeIdentity(node) {
  return node && node.handle !== undefined ? node.handle : node;
}

function isDialogOk(result) {
  const okValue = DialogResult && DialogResult.Ok && DialogResult.Ok.value !== undefined
    ? DialogResult.Ok.value
    : DialogResult.Ok;
  const resultValue = result && result.value !== undefined ? result.value : result;
  return resultValue === okValue;
}

function getComboIndex(combo) {
  if (!combo) return 0;
  if (typeof combo.getSelectedIndex === 'function') return combo.getSelectedIndex();
  if (Number.isInteger(combo.selectedIndex)) return combo.selectedIndex;
  return 0;
}

function getSwitchValue(sw) {
  if (!sw) return false;
  if (typeof sw.getValue === 'function') return !!sw.getValue();
  return !!sw.value;
}

function getPickerFont(picker) {
  if (!picker) return null;
  if (typeof picker.getFont === 'function') return picker.getFont();
  if (picker.font) return picker.font;
  return null;
}

function unwrapHandle(obj) {
  return obj && obj.handle !== undefined ? obj.handle : obj;
}

function getFontFamilyName(picker, font) {
  if (font && typeof font.familyName === 'string' && font.familyName) {
    return font.familyName;
  }
  const fontHandle = unwrapHandle(font);
  if (fontHandle && FontApi && typeof FontApi.getFamilyName === 'function') {
    try {
      const name = FontApi.getFamilyName(fontHandle);
      if (name) return name;
    } catch (e) {
      // 忽略，继续回退
    }
  }
  if (picker) {
    try {
      const fam = typeof picker.getFontFamily === 'function'
        ? picker.getFontFamily()
        : picker.fontFamily;
      if (fam && typeof fam.getName === 'function') return fam.getName();
      if (fam && fam.name) return fam.name;
    } catch (e) {
      // 忽略
    }
    try {
      const txt = typeof picker.getText === 'function' ? picker.getText() : picker.text;
      if (txt) return txt;
    } catch (e) {
      // 忽略
    }
  }
  return '';
}

function getMasterSpreads(doc) {
  if (NodeChildType && NodeChildType.MasterSpread !== undefined && NodeChildrenOnly) {
    const root = doc.rootNode;
    if (root) {
      return new NodeChildrenOnly(root.handle, NodeChildType.MasterSpread, false);
    }
  }
  return doc.masterSpreads || null;
}

function collectTextNodes(doc) {
  const roots = [];
  const sources = [
    ['pages', doc.spreads, false],
    ['masters', getMasterSpreads(doc), true],
  ];
  for (const [, spreads, isMaster] of sources) {
    if (!spreads) continue;
    const arr = typeof spreads.toArray === 'function' ? spreads.toArray() : spreads;
    for (const node of arr || []) roots.push({ node, isMaster });
  }

  const nodes = [];
  const visited = new Set();
  for (let i = 0; i < roots.length; i++) {
    const { node, isMaster } = roots[i];
    if (!node) continue;
    const id = nodeIdentity(node);
    if (visited.has(id)) continue;
    visited.add(id);

    if (node.isTextNode) nodes.push({ node, isMaster });
    const children = node.children;
    if (children && typeof children.toArray === 'function') {
      for (const child of children.toArray()) roots.push({ node: child, isMaster });
    }
  }
  return nodes;
}

function getReadableLength(story) {
  if (typeof story.text === 'string') return story.text.length;
  const len = story.getLength();
  const full = story.getText(0, len);
  if (full.length === len) return len;
  let low = 1;
  let high = len;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    let ok = false;
    try {
      ok = story.getText(0, mid).length === mid;
    } catch (e) {
      ok = false;
    }
    if (ok) low = mid + 1;
    else high = mid;
  }
  return Math.max(0, low - 1);
}

function getNodeRange(node) {
  const story = node.story;
  const range = node.storyRange;
  if (!story || !range) return null;
  const readableMax = getReadableLength(story);
  const begin = Math.max(0, range.begin || 0);
  const rawEnd = Number.isInteger(range.end) ? range.end : begin + (range.length || 0);
  const end = Math.min(rawEnd, readableMax);
  if (end <= begin) return null;
  return { story, begin, end };
}

function getParagraphStyleName(story, pos) {
  try {
    const atts = story.getParagraphAtts(pos);
    if (!atts) return '';
    return atts.getStringValue(ParagraphAttStringType.StyleName) || '';
  } catch (e) {
    return '';
  }
}

// 收集文档中所有段落样式名，并识别当前光标/选区所在的段落样式
function scanDocumentStyles(doc, nodes) {
  const styleSet = new Set();
  const storyRuns = new Map();

  for (const { node } of nodes) {
    const r = getNodeRange(node);
    if (!r) continue;
    const sid = storyIdentity(r.story);
    if (storyRuns.has(sid)) continue;

    const runs = [];
    let pos = r.begin;
    while (pos < r.end) {
      const styleName = getParagraphStyleName(r.story, pos);
      let runEnd = r.end;
      try {
        runEnd = Math.min(r.end, r.story.getParagraphAttsRunEnd(pos, r.end));
      } catch (e) {
        runEnd = r.end;
      }
      if (runEnd <= pos) runEnd = pos + 1;
      styleSet.add(styleName || '（无段落样式）');
      runs.push({ begin: pos, end: runEnd, styleName: styleName || '（无段落样式）' });
      pos = runEnd;
    }
    storyRuns.set(sid, runs);
  }

  let activeStyle = null;
  try {
    const sel = doc.selection;
    if (sel && sel.length > 0) {
      const item = sel.at(0);
      if (item && item.node && item.node.isTextNode && item.node.story) {
        const textSel = item.getSubSelectionOfType(SubSelectionType.Text);
        const pos = textSel && textSel.ranges && textSel.ranges.length
          ? textSel.ranges[0].begin
          : (item.node.storyRange ? item.node.storyRange.begin : 0);
        activeStyle = getParagraphStyleName(item.node.story, pos) || '（无段落样式）';
      }
    }
  } catch (e) {
    activeStyle = null;
  }

  const styles = Array.from(styleSet).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return { styles, activeStyle, storyRuns };
}

function findSpreadNode(node) {
  let current = node;
  for (let depth = 0; current && depth < 64; depth++) {
    try {
      if (current.isSpreadNode) return current;
      current = current.parent;
    } catch (e) {
      return null;
    }
  }
  return null;
}

function ensureCurrentSpread(doc, spread) {
  if (!spread) return;
  try {
    const current = doc.currentSpread;
    if (current && nodeIdentity(current) === nodeIdentity(spread)) return;
    doc.executeCommand(DocumentCommand.createSetCurrentSpread(spread));
  } catch (e) {
    // 忽略切换失败
  }
}

function wrapStoryDelta(rawHandle) {
  if (!rawHandle) return null;
  if (rawHandle.handle !== undefined) return rawHandle;
  if (typeof StoryDelta === 'function') {
    try {
      return new StoryDelta(rawHandle);
    } catch (e) {
      // 回退到轻量包装
    }
  }
  return { handle: rawHandle };
}

function createFontDeltaForChoice(choice) {
  if (choice.preserveWeight && choice.familyName) {
    try {
      return wrapStoryDelta(StoryDeltaApi.createFamilyNameDelta(choice.familyName));
    } catch (e) {
      // 回退到 createFontDelta
    }
  }
  const fontHandle = unwrapHandle(choice.font);
  if (fontHandle) {
    const field = choice.preserveWeight ? FontField.FamilyName : FontField.PostscriptName;
    return wrapStoryDelta(StoryDeltaApi.createFontDelta(field, fontHandle));
  }
  if (choice.familyName) {
    return wrapStoryDelta(StoryDeltaApi.createFamilyNameDelta(choice.familyName));
  }
  return null;
}

function showConfigDialog(styles, activeStyle) {
  const dlg = Dialog.create(`Affinity 复合字体设置 ${VERSION}`);
  const col = dlg.addColumn();

  const scopeGroup = col.addGroup('作用范围（按段落样式）');
  const options = ['[全部段落样式]', ...styles];
  let defaultIdx = 0;
  if (activeStyle) {
    const idx = options.indexOf(activeStyle);
    if (idx >= 0) defaultIdx = idx;
  }
  const styleCombo = scopeGroup.addComboBox('目标段落样式：', options, defaultIdx);

  const fontGroup = col.addGroup('字符集字体分配');
  const pickers = {};
  for (const rule of CHARSET_RULES) {
    pickers[rule.key] = fontGroup.addFontPicker(`${rule.label}：`);
  }

  const optGroup = col.addGroup('应用选项');
  const preserveWeightSwitch = optGroup.addSwitch('仅切换字体家族（尽量保留原有字重/斜体）', true);
  optGroup.addStaticText(
    '',
    '说明：SDK 暂不支持实时监听文本输入，新增文字后请再次运行本脚本；应用后可通过撤销恢复。'
  );

  if (!isDialogOk(dlg.runModal())) return null;

  const selectedIdx = getComboIndex(styleCombo);
  const targetStyle = selectedIdx === 0 ? null : options[selectedIdx];
  const preserveWeight = getSwitchValue(preserveWeightSwitch);

  const fontMap = {};
  for (const rule of CHARSET_RULES) {
    const picker = pickers[rule.key];
    const font = getPickerFont(picker);
    const familyName = getFontFamilyName(picker, font);
    fontMap[rule.key] = { font, familyName, preserveWeight };
  }

  return { targetStyle, fontMap };
}

function main() {
  const doc = Document.current;
  if (!doc) {
    alert('请先打开一个 Affinity 文档。');
    return;
  }

  const nodes = collectTextNodes(doc);
  if (!nodes.length) {
    alert('文档中没有可处理的文本对象。');
    return;
  }

  const { styles, activeStyle } = scanDocumentStyles(doc, nodes);
  if (!styles.length) {
    alert('未读取到任何有效文本范围。');
    return;
  }

  const config = showConfigDialog(styles, activeStyle);
  if (!config) {
    console.log('用户已取消复合字体设置。');
    return;
  }

  const deltas = {};
  for (const rule of CHARSET_RULES) {
    deltas[rule.key] = createFontDeltaForChoice(config.fontMap[rule.key]);
  }

  // 构建母版 Story -> 母版源节点映射
  const masterSourceByStory = new Map();
  for (const item of nodes) {
    if (!item.isMaster) continue;
    const r = getNodeRange(item.node);
    if (!r) continue;
    const sid = storyIdentity(r.story);
    if (!masterSourceByStory.has(sid)) masterSourceByStory.set(sid, []);
    masterSourceByStory.get(sid).push({ node: item.node, begin: r.begin, end: r.end });
  }

  let originalSpread = null;
  try {
    originalSpread = doc.currentSpread;
  } catch (e) {
    originalSpread = null;
  }

  const appliedCounts = { cjk: 0, latin: 0, punct: 0 };
  const visitedRanges = new Set();

  for (const item of nodes) {
    const r = getNodeRange(item.node);
    if (!r) continue;

    // 如果是页面上的母版实例，尝试路由到母版源节点
    let targetNode = item.node;
    if (!item.isMaster) {
      const masters = masterSourceByStory.get(storyIdentity(r.story));
      if (masters) {
        const hit = masters.find(m => r.begin >= m.begin && r.end <= m.end);
        if (hit) targetNode = hit.node;
      }
    }

    const dedupeKey = `${storyIdentity(r.story)}:${r.begin}:${r.end}`;
    if (visitedRanges.has(dedupeKey)) continue;
    visitedRanges.add(dedupeKey);

    // 按段落样式区间收集匹配的 StoryRange
    const rangesByKey = { cjk: [], latin: [], punct: [] };
    let pos = r.begin;
    while (pos < r.end) {
      const styleName = getParagraphStyleName(r.story, pos) || '（无段落样式）';
      let runEnd = r.end;
      try {
        runEnd = Math.min(r.end, r.story.getParagraphAttsRunEnd(pos, r.end));
      } catch (e) {
        runEnd = r.end;
      }
      if (runEnd <= pos) runEnd = pos + 1;

      if (!config.targetStyle || styleName === config.targetStyle) {
        const slice = r.story.getText(pos, runEnd - pos);
        for (const rule of CHARSET_RULES) {
          if (!deltas[rule.key]) continue;
          rule.regex.lastIndex = 0;
          let m;
          while ((m = rule.regex.exec(slice)) !== null) {
            rangesByKey[rule.key].push(
              new StoryRange(pos + m.index, pos + m.index + m[0].length)
            );
          }
        }
      }
      pos = runEnd;
    }

    const spread = findSpreadNode(targetNode);
    for (const rule of CHARSET_RULES) {
      const list = rangesByKey[rule.key];
      if (!list.length || !deltas[rule.key]) continue;
      ensureCurrentSpread(doc, spread);
      const sel = Selection.create(doc, targetNode);
      sel.addSubSelectionForNode(targetNode, TextSelection.create(list));
      doc.executeCommand(DocumentCommand.createFormatText(sel, deltas[rule.key]));
      appliedCounts[rule.key] += list.length;
    }
  }

  ensureCurrentSpread(doc, originalSpread);

  const summary = [
    `Affinity 复合字体套用完成（目标样式：${config.targetStyle || '全部段落样式'}）`,
    `• 中文 / CJK：${appliedCounts.cjk} 处片段`,
    `• 西文与数字：${appliedCounts.latin} 处片段`,
    `• 中日韩标点：${appliedCounts.punct} 处片段`,
  ].join('\n');
  console.log(summary);
  alert(summary);
}

main();
