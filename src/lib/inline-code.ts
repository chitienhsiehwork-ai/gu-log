export interface InlineSegment {
  code: boolean;
  text: string;
}

/**
 * 把元件 prop 裡的 `x` 切成程式碼片段，讓元件用 <code> 節點顯示，不經過 set:html。
 * 只認單個反引號成對、中間有字的寫法；反引號落單或出現空片段時整串當純文字，
 * 寧可原樣顯示也不要半套格式。
 */
export function splitInlineCode(value: string): InlineSegment[] {
  const parts = value.split('`');
  const paired = parts.length % 2 === 1;
  const hasEmptyCode = parts.some((text, index) => index % 2 === 1 && text.length === 0);
  if (!paired || hasEmptyCode) return [{ code: false, text: value }];
  return parts
    .map((text, index) => ({ code: index % 2 === 1, text }))
    .filter((segment) => segment.text.length > 0);
}
