// Affinity CJK Punctuation Width
// Version: 0.1.1
// Adjust Chinese/CJK punctuation widths by setting CharacterSpacing (Tracking)
// according to three mainstream Chinese punctuation layout styles:
//   - 全角式 (Full-width): 0‰ (Affinity default)
//   - 开明式 (Kaiming): sentence-ending stops (。？！) at 0‰; inline pauses
//     (、，．；：) and closing quotes/brackets at -500‰
//   - 半角式 (Half-width): all trailing-space CJK punctuation at -500‰
// Scope: selected text characters when characters are really selected,
// otherwise the whole document (pages + accessible master pages).
// Target: Affinity by Canva desktop scripting API (SDK 3.3.3)
// License: MIT

'use strict';

const { Document } = require('/document.js');
const { GlyphAttDoubleType } = require('/glyphatts.js');
const { Selection, TextSelection, SubSelectionType } = require('/selections.js');
const { StoryDelta } = require('/storydelta.js');
const { DocumentCommand } = require('/commands.js');
const { StoryRange } = require('affinity:story');
const { NodeChildType, NodeChildrenOnly } = require('/nodes.js');
const { Dialog, DialogResult } = require('/dialog.js');

const VERSION = '0.1.1';

// 句末点号：开明式下保持全角（0‰），半角式下压缩为半角（-500‰）
const SENTENCE_END_PUNCTUATION = '。？！';
// 句内点号：开明式与半角式下均压缩为半角（-500‰）
const INLINE_DOT_PUNCTUATION = '、，．；：';
// 右配对标点（后引号、后括号）：空白在右侧，开明式与半角式下均压缩为半角（-500‰）
const CLOSING_PUNCTUATION = '”’〞〟）］｝〉》」』】〕〗〙〛';
// 开引号、开括号（空白在左侧）：仅作上下文参考，不通过 Tracking 压缩以免压到自身墨迹
const OPENING_PUNCTUATION = '‘“〝（［｛〈《「『【〔〖〘〚';

const ALL_TRAILING_PUNCTUATION =
  `${SENTENCE_END_PUNCTUATION}${INLINE_DOT_PUNCTUATION}${CLOSING_PUNCTUATION}`;
const ALL_CJK_PUNCTUATION =
  `${OPENING_PUNCTUATION}${ALL_TRAILING_PUNCTUATION}`;

const TRACKING = {
  full: 0,
  half: -0.5,
};

const STYLES = [
  { id: 'full', label: '全角式（恢复 Affinity 默认 0‰：全部标点占 1 汉字宽）' },
  { id: 'kaiming', label: '开明式（句末点号全角 0‰；句内点号与左右配对标点半角 -500‰）' },
  { id: 'half', label: '半角式（所有右侧留白与左配对标点均压缩为半角 -500‰）' },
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

function formatTracking(tracking) {
  return `${Math.round(tracking * 1000)}‰`;
}

function isDialogOk(result) {
  const okValue = DialogResult && DialogResult.Ok && DialogResult.Ok.value !== undefined
    ? DialogResult.Ok.value
    : DialogResult.Ok;
  const resultValue = result && result.value !== undefined ? result.value : result;
  return resultValue === okValue;
}

function getRadioIndex(radio) {
  if (!radio) return 0;
  if (typeof radio.getSelectedIndex === 'function') return radio.getSelectedIndex();
  if (Number.isInteger(radio.selectedIndex)) return radio.selectedIndex;
  return 0;
}

function getSwitchValue(sw) {
  if (!sw) return false;
  if (typeof sw.getValue === 'function') return !!sw.getValue();
  return !!sw.value;
}

const storyInfoCache = new Map();

function findFirstUnreadableOffset(story, length) {
  let low = 1;
  let high = length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    let readable = false;
    try {
      readable = story.getText(0, middle).length === middle;
    } catch (error) {
      readable = false;
    }
    if (readable) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

function getStoryInfo(story) {
  if (typeof story.text === 'string') {
    return { text: story.text, gap: story.text.length };
  }
  const identity = storyIdentity(story);
  const cached = storyInfoCache.get(identity);
  if (cached !== undefined) return cached;

  const length = story.getLength();
  const text = story.getText(0, length);
  let gap = text.length;
  if (text.length < length) {
    gap = findFirstUnreadableOffset(story, length);
    if (!(gap >= 0 && gap <= text.length)) gap = text.length;
  }
  const info = { text, gap };
  storyInfoCache.set(identity, info);
  return info;
}

function getNodeStoryText(node) {
  const storyInterface = node.storyInterface;
  const interfaceSource = storyInterface && {
    story: storyInterface.story,
    range: storyInterface.storyRange,
    selectionNode: storyInterface.node || node,
  };
  const sources = [
    { story: node.story, range: node.storyRange, selectionNode: node },
    interfaceSource,
  ].filter(source => source && source.story && source.range);

  for (const source of sources) {
    const { story, range, selectionNode } = source;
    const end = Number.isInteger(range.end)
      ? range.end
      : Number.isInteger(range.begin) && Number.isInteger(range.length)
        ? range.begin + range.length
        : NaN;
    if (!Number.isInteger(range.begin) || !Number.isInteger(end) ||
        range.begin < 0 || end <= range.begin) {
      continue;
    }
    const info = getStoryInfo(story);
    const readableEnd = Math.min(end, info.gap);
    if (readableEnd <= range.begin) continue;
    return {
      story,
      begin: range.begin,
      end: readableEnd,
      text: story.getText(range.begin, readableEnd - range.begin),
      selectionNode,
    };
  }
  throw new Error('无法读取文本对象的有效 Story 范围。');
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

function collectTextNodes(doc, sources) {
  const roots = [];
  const errors = [];
  for (const [kind, label, isMaster] of sources) {
    try {
      let spreads = null;
      if (kind === 'pages') spreads = doc.spreads;
      else if (kind === 'masters') spreads = getMasterSpreads(doc);
      if (!spreads) continue;
      if (typeof spreads.toArray === 'function') spreads = spreads.toArray();
      for (const node of spreads || []) roots.push({ node, label, isMaster });
    } catch (error) {
      errors.push(`读取${label}列表失败：${errorMessage(error)}`);
    }
  }

  const nodes = [];
  const visited = new Set();
  for (let cursor = 0; cursor < roots.length; cursor++) {
    const { node, label, isMaster } = roots[cursor];
    if (!node) continue;
    const identity = nodeIdentity(node);
    if (visited.has(identity)) continue;
    visited.add(identity);

    try {
      if (node.isTextNode) {
        nodes.push({ node, label: `${label}文本对象 ${nodes.length + 1}`, isMaster });
      }
      const children = node.children;
      if (children && typeof children.toArray === 'function') {
        for (const child of children.toArray()) {
          roots.push({ node: child, label, isMaster });
        }
      }
    } catch (error) {
      errors.push(`遍历节点失败：${errorMessage(error)}`);
    }
  }
  return { nodes, errors };
}

function buildMasterStoryMap(nodes) {
  const map = new Map();
  for (const item of nodes) {
    if (!item.isMaster) continue;
    try {
      const story = item.node.story;
      const range = item.node.storyRange;
      if (!story || !range) continue;
      const sid = storyIdentity(story);
      if (!map.has(sid)) map.set(sid, []);
      map.get(sid).push({
        node: item.node,
        begin: Number.isInteger(range.begin) ? range.begin : 0,
        end: Number.isInteger(range.end) ? range.end : 0,
      });
    } catch (e) {
      // 忽略
    }
  }
  return map;
}

function findMasterSource(masterByStory, story, begin, end) {
  if (!masterByStory) return null;
  const entries = masterByStory.get(storyIdentity(story));
  if (!entries) return null;
  for (const entry of entries) {
    if (begin >= entry.begin && end <= entry.end) return entry.node;
  }
  return null;
}

function getTextSelection(item) {
  if (typeof item.getSubSelectionOfType === 'function' && SubSelectionType) {
    try {
      const found = item.getSubSelectionOfType(SubSelectionType.Text);
      if (found) return found;
    } catch (e) {
      // 回退
    }
  }
  for (const sub of item.subSelections || []) {
    if (sub instanceof TextSelection) return sub;
  }
  return null;
}

function getSelectedRanges(textSelection) {
  if (!textSelection) return [];
  const result = [];
  for (const range of textSelection.ranges || []) {
    const begin = range && range.begin;
    const end = range && range.end;
    if (!Number.isInteger(begin) || !Number.isInteger(end) || begin === end) continue;
    result.push({ begin: Math.min(begin, end), end: Math.max(begin, end) });
  }
  return result;
}

function readTextSelections(doc) {
  let selection;
  try {
    selection = doc.selection;
  } catch (e) {
    return null;
  }
  if (!selection || !selection.length) return null;

  const selections = [];
  for (let i = 0; i < selection.length; i++) {
    const item = selection.at(i);
    const node = item ? item.node : null;
    if (!node || !node.isTextNode) continue;
    const ranges = getSelectedRanges(getTextSelection(item));
    if (ranges.length) selections.push({ node, ranges });
  }
  return selections.length ? selections : null;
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
    // 忽略
  }
}

function showStyleDialog(scopeLabel) {
  const dlg = Dialog.create(`中文标点宽度调整 ${VERSION}`);
  const col = dlg.addColumn();

  const scopeGroup = col.addGroup('作用范围');
  scopeGroup.addStaticText('当前目标：', scopeLabel);

  const styleGroup = col.addGroup('选择标点排版方式');
  const styleRadio = styleGroup.addRadioGroup(
    '',
    STYLES.map(s => s.label),
    1 // 默认选中：开明式
  );

  const optGroup = col.addGroup('标点挤压选项');
  const compressOpeningLeftSwitch = optGroup.addSwitch(
    '同时压缩左配对标点（“「（《等）左侧留白（对前一字符设 -500‰）',
    true
  );
  const squeezeAdjacentEndSwitch = optGroup.addSwitch(
    '开明式下，句末点号后接其他标点时仍挤压为半角（如 。” 中的 。）',
    true
  );

  if (!isDialogOk(dlg.runModal())) return null;

  const styleIndex = getRadioIndex(styleRadio);
  const style = STYLES[styleIndex] || STYLES[1];
  const compressOpeningLeft = getSwitchValue(compressOpeningLeftSwitch);
  const squeezeAdjacentEnd = getSwitchValue(squeezeAdjacentEndSwitch);
  return {
    styleId: style.id,
    styleLabel: style.label,
    compressOpeningLeft,
    squeezeAdjacentEnd,
  };
}

function resolveTargetTracking(ch, nextCh, styleId, squeezeAdjacentEnd) {
  if (styleId === 'full') {
    return TRACKING.full;
  }
  if (styleId === 'half') {
    return TRACKING.half;
  }
  // 开明式
  if (SENTENCE_END_PUNCTUATION.indexOf(ch) !== -1) {
    if (squeezeAdjacentEnd && nextCh && ALL_CJK_PUNCTUATION.indexOf(nextCh) !== -1) {
      return TRACKING.half;
    }
    return TRACKING.full;
  }
  return TRACKING.half;
}

function isWhitespaceOrLineBreak(ch) {
  return !ch || /^[\s\u2028\u2029\uFEFF]$/.test(ch);
}

function collectPunctuationTargets(
  scopes,
  styleId,
  compressOpeningLeft,
  squeezeAdjacentEnd,
  errors
) {
  const targets = [];
  const seen = new Map();
  let matches = 0;
  let skipped = 0;
  let failed = 0;

  function addCandidateTarget(scope, begin, end, targetTracking, chDesc) {
    const sid = storyIdentity(scope.story);
    let storyMap = seen.get(sid);
    if (!storyMap) {
      storyMap = new Set();
      seen.set(sid, storyMap);
    }
    const key = `${begin}:${end}`;
    if (storyMap.has(key)) return;
    storyMap.add(key);
    matches++;

    try {
      const atts = scope.story.getGlyphAtts(begin);
      const current = atts.getDoubleValue(GlyphAttDoubleType.CharacterSpacing);
      if (Number.isFinite(current) && Math.abs(current - targetTracking) < 1e-6) {
        skipped++;
        return;
      }
    } catch (error) {
      failed++;
      errors.push(`${scope.label} 索引 ${begin}（${chDesc}）读取 Tracking 失败：${errorMessage(error)}`);
      return;
    }

    const masterNode = findMasterSource(scope.masterByStory, scope.story, begin, end);
    targets.push({
      node: masterNode || scope.selectionNode,
      story: scope.story,
      begin,
      end,
      tracking: targetTracking,
      ch: chDesc,
      label: scope.label,
    });
  }

  const trailingRegex = new RegExp(`[${ALL_TRAILING_PUNCTUATION}]`, 'gu');
  const openingRegex = new RegExp(`[${OPENING_PUNCTUATION}]`, 'gu');

  for (const scope of scopes) {
    // 1. 右侧留白标点（句末点号、句内点号、右配对标点）：直接调整该标点自身
    trailingRegex.lastIndex = 0;
    let m;
    while ((m = trailingRegex.exec(scope.text)) !== null) {
      if (m.index >= scope.scanLength) break;
      const ch = m[0];
      const nextCh = scope.text[m.index + ch.length] || '';
      const begin = scope.begin + m.index;
      const end = begin + ch.length;
      const targetTracking = resolveTargetTracking(
        ch, nextCh, styleId, squeezeAdjacentEnd
      );
      addCandidateTarget(scope, begin, end, targetTracking, ch);
    }

    // 2. 左侧留白标点（开引号、开括号）：通过调整其前一个可见字符的 Tracking 压缩左侧空白
    if (compressOpeningLeft) {
      openingRegex.lastIndex = 0;
      while ((m = openingRegex.exec(scope.text)) !== null) {
        if (m.index >= scope.scanLength) break;
        if (m.index === 0) continue; // 无前导字符（位于文本起点或选区起点）则跳过
        const openCh = m[0];
        const prevCh = scope.text[m.index - 1];
        if (isWhitespaceOrLineBreak(prevCh)) continue;

        const prevBegin = scope.begin + m.index - 1;
        const prevEnd = prevBegin + 1;
        // 若前导字符本身是句末点号，遵循开明式规则；否则在开明式/半角式下设 -500‰，全角式设 0‰
        let targetTracking = styleId === 'full' ? TRACKING.full : TRACKING.half;
        if (styleId === 'kaiming' && SENTENCE_END_PUNCTUATION.indexOf(prevCh) !== -1) {
          targetTracking = squeezeAdjacentEnd ? TRACKING.half : TRACKING.full;
        }
        addCandidateTarget(scope, prevBegin, prevEnd, targetTracking, `${prevCh}(前接${openCh})`);
      }
    }
  }

  return { targets, matches, skipped, failed };
}

function applyTargets(doc, targets, errors, restoreSpread) {
  // 按 (node, tracking) 分组，再按 spread 分桶
  const groups = new Map();
  for (const t of targets) {
    const key = `${nodeIdentity(t.node)}:${t.tracking}`;
    if (!groups.has(key)) {
      groups.set(key, {
        node: t.node,
        tracking: t.tracking,
        ranges: [],
        spread: findSpreadNode(t.node),
      });
    }
    groups.get(key).ranges.push(new StoryRange(t.begin, t.end));
  }

  const buckets = new Map();
  for (const g of groups.values()) {
    const sid = g.spread ? nodeIdentity(g.spread) : '__none__';
    if (!buckets.has(sid)) buckets.set(sid, { spread: g.spread, groups: [] });
    buckets.get(sid).groups.push(g);
  }

  let applied = 0;
  let failed = 0;

  for (const bucket of buckets.values()) {
    ensureCurrentSpread(doc, bucket.spread);
    for (const g of bucket.groups) {
      try {
        const sel = Selection.create(doc, g.node);
        sel.addSubSelectionForNode(g.node, TextSelection.create(g.ranges));
        doc.executeCommand(
          DocumentCommand.createFormatText(
            sel,
            StoryDelta.createGlyphDouble(GlyphAttDoubleType.CharacterSpacing, g.tracking)
          )
        );
        applied += g.ranges.length;
      } catch (error) {
        failed += g.ranges.length;
        errors.push(`节点 ${nodeIdentity(g.node)} 写入 ${formatTracking(g.tracking)} 失败：${errorMessage(error)}`);
      }
    }
  }

  if (restoreSpread) ensureCurrentSpread(doc, restoreSpread);
  return { applied, failed, spreadCount: buckets.size };
}

function main() {
  const doc = Document.current;
  if (!doc) {
    alert('请先打开一个 Affinity 文档。');
    return;
  }

  let originalSpread = null;
  try {
    originalSpread = doc.currentSpread;
  } catch (e) {
    originalSpread = null;
  }

  const errors = [];
  const selections = readTextSelections(doc);
  const scopes = [];
  let scopeLabel = '';

  if (selections) {
    const masters = collectTextNodes(doc, [['masters', '母版页', true]]);
    errors.push(...masters.errors);
    const masterByStory = buildMasterStoryMap(masters.nodes);

    let idx = 0;
    for (const { node, ranges } of selections) {
      const label = `选取项 ${++idx}`;
      try {
        const range = getNodeStoryText(node);
        for (const r of ranges) {
          const begin = Math.max(r.begin, range.begin);
          const end = Math.min(r.end, range.end);
          if (end <= begin) continue;
          const contextEnd = Math.min(end + 1, range.end);
          const offset = range.begin;
          scopes.push({
            label,
            story: range.story,
            begin,
            end,
            text: range.text.slice(begin - offset, contextEnd - offset),
            scanLength: end - begin,
            masterByStory,
            selectionNode: range.selectionNode,
          });
        }
      } catch (error) {
        errors.push(`${label}：${errorMessage(error)}`);
      }
    }
    scopeLabel = `当前选区（${scopes.length} 处文本范围）`;
  } else {
    const collection = collectTextNodes(doc, [
      ['pages', '页面', false],
      ['masters', '母版页', true],
    ]);
    errors.push(...collection.errors);
    const masterByStory = buildMasterStoryMap(collection.nodes);
    for (const item of collection.nodes) {
      try {
        const range = getNodeStoryText(item.node);
        scopes.push({
          label: item.label,
          story: range.story,
          begin: range.begin,
          end: range.end,
          text: range.text,
          scanLength: range.text.length,
          masterByStory,
          selectionNode: range.selectionNode,
        });
      } catch (error) {
        errors.push(`${item.label}：${errorMessage(error)}`);
      }
    }
    scopeLabel = `整个文档（${scopes.length} 个文本对象）`;
  }

  if (!scopes.length) {
    alert('未找到可处理的文本内容。');
    return;
  }

  const choice = showStyleDialog(scopeLabel);
  if (!choice) {
    console.log('用户已取消标点宽度调整。');
    return;
  }

  const scan = collectPunctuationTargets(
    scopes,
    choice.styleId,
    choice.compressOpeningLeft,
    choice.squeezeAdjacentEnd,
    errors
  );

  if (!scan.targets.length) {
    const msg = `标点检查完成（${choice.styleId}）：命中 ${scan.matches} 处，均已符合目标宽度，无需修改。`;
    console.log(msg);
    alert(msg);
    return;
  }

  const execResult = applyTargets(doc, scan.targets, errors, originalSpread);
  const report = [
    `Affinity 中文标点宽度调整 ${VERSION}`,
    `排版模式：${choice.styleLabel}`,
    `作用范围：${scopeLabel}`,
    `涉及 spread：${execResult.spreadCount} 个`,
    `命中标点：${scan.matches}，已是目标宽度跳过：${scan.skipped}，成功设置：${execResult.applied}，失败：${scan.failed + execResult.failed}`,
    `异常数：${errors.length}`,
    ...errors.map(e => `• ${e}`),
  ];
  console.log(report.join('\n'));
  alert(
    `已完成「${choice.styleId === 'full' ? '全角式' : choice.styleId === 'kaiming' ? '开明式' : '半角式'}」标点宽度调整：\n` +
    `命中 ${scan.matches} 处，跳过 ${scan.skipped} 处，成功写入 ${execResult.applied} 处。`
  );
}

main();
