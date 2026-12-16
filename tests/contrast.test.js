// 햇빛 아래에서도 읽히는 색: tokens.css의 색 조합이 대비 기준을 넘는지 라이트·다크 모두 확인한다.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8')
const block = selector => {
  const start = css.indexOf(`${selector} {`)
  const body = css.slice(start, css.indexOf('}', start))
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})\b/g)].map(m => [m[1], m[2]]))
}
const light = block(':root')
const dark = { ...light, ...block(':root[data-theme="dark"]') }

const luminance = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const PAIRS = [
  // [글자, 바탕, 최소 대비]
  ['ink', 'bg', 7], ['ink', 'surface', 7], ['ink', 'surface-2', 7],
  ['muted', 'bg', 4.5], ['muted', 'surface', 4.5], ['muted', 'surface-2', 4.5],
  ['accent', 'surface', 4.5], ['accent', 'bg', 4.5], ['accent-ink', 'accent', 7], ['accent', 'accent-soft', 4.5],
  ['todo', 'surface', 4.5], ['todo', 'todo-soft', 4.5],
  ['done', 'surface', 4.5], ['done', 'done-soft', 4.5],
  ['danger', 'surface', 4.5], ['danger', 'danger-soft', 4.5],
  ['sign-ink', 'sign', 7],
  ['line-strong', 'surface', 3], ['line-strong', 'bg', 3]
]

for (const [name, colors] of [['light', light], ['dark', dark]]) {
  test(`${name} colors meet the contrast targets`, () => {
    const failures = PAIRS
      .map(([fg, bg, min]) => ({ fg, bg, min, value: ratio(colors[fg], colors[bg]) }))
      .filter(pair => pair.value < pair.min)
      .map(pair => `${pair.fg} on ${pair.bg}: ${pair.value.toFixed(2)} < ${pair.min}`)
    assert.deepEqual(failures, [])
  })
}
