// WebLab（文章裡的「網頁拆解實驗室」：CSS 滑桿和 iPhone／Vercel／GitHub 路線圖）的
// build-time DOM contract 和 Markdown 投影。互動區只有 JavaScript 才有意義，
// Markdown 只取標題和那份藏起來的文字清單（CSS 每一格的說明，或路線圖每一步的對白）。
import {
  NON_EMPTY,
  attrs,
  child,
  elementChildren,
  fail,
  hasIdentity,
  node,
  optional,
  repeated,
} from './dom-contract-schema.mjs';

export const WEB_LAB_SCENARIOS = Object.freeze([
  'css',
  'open',
  'read',
  'write',
  'claude',
  'deploy',
]);

const inlineCode = node('code', [], { text: 'any' });
const textItem = node('li', [], {
  attributes: attrs(
    {},
    { dataEdges: NON_EMPTY, dataPulse: NON_EMPTY, dataColor: ['blue', 'gold', 'green', 'red'] }
  ),
  text: 'any',
  children: [child(node('strong')), repeated(inlineCode, 0)],
});
const cssBody = node('div', ['web-lab-css'], { opaque: true });
const routeBody = node('div', ['web-lab-route'], { opaque: true });

export const webLabRoot = node('figure', ['web-lab'], {
  attributes: attrs({
    dataMarkdownAdapter: 'web-lab',
    dataScenario: [...WEB_LAB_SCENARIOS],
    dataLang: ['zh', 'en'],
  }),
  children: [
    child(
      node('figcaption', ['web-lab-head'], {
        children: [child(node('span', ['web-lab-title'])), child(node('span', ['web-lab-hint']))],
      })
    ),
    optional(cssBody),
    optional(routeBody),
    child(
      node('ol', ['web-lab-text'], {
        attributes: attrs({ hidden: true }),
        children: [repeated(textItem, 1)],
      })
    ),
  ],
  check(candidate, sourceName) {
    const want = candidate.properties.dataScenario === 'css' ? cssBody : routeBody;
    const bodies = elementChildren(candidate).filter(
      (item) => hasIdentity(item, cssBody) || hasIdentity(item, routeBody)
    );
    if (bodies.length !== 1 || !hasIdentity(bodies[0], want)) {
      fail(sourceName, 'web-lab body disagrees with data-scenario');
    }
  },
});

function plain(value) {
  return value.replaceAll('⁠', '').replaceAll(' ', ' ');
}

function rawText(item) {
  if (item.type === 'text') return plain(item.value);
  return (item.children ?? []).map(rawText).join('');
}

// 清單裡只有文字、<strong> 和 <code>（DOM contract 已經擋掉其他東西）。
function inline(item) {
  if (item.type === 'text') {
    return plain(item.value)
      .replace(/\s+/g, ' ')
      .replace(/([\\`*_[\]])/g, '\\$1')
      .replaceAll('<', '&lt;');
  }
  if (item.type !== 'element') return '';
  if (item.tagName === 'code') return `\`${rawText(item)}\``;
  const inner = (item.children ?? []).map(inline).join('').trim();
  return item.tagName === 'strong' ? `**${inner}**` : inner;
}

function byClass(root, className, sourceName) {
  const found = elementChildren(root).flatMap((item) =>
    item.properties?.className?.includes(className)
      ? [item]
      : elementChildren(item).filter((nested) => nested.properties?.className?.includes(className))
  );
  if (found.length !== 1) fail(sourceName, `WebLab ${className} expected exactly once`);
  return found[0];
}

export function projectWebLab(root, context) {
  const title = inline(byClass(root, 'web-lab-title', context.sourceName));
  const items = elementChildren(byClass(root, 'web-lab-text', context.sourceName));
  const lines = items.map((item, index) => `${index + 1}. ${inline(item)}`);
  return `**${title}**\n\n${lines.join('\n')}\n\n`;
}
