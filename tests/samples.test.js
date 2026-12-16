// 실제 자료(samples/)가 오류 없이 들어오는지
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { readTripText, summarize, findGaps, findRef } from '../src/import/index.js'

const dir = new URL('../samples/', import.meta.url)
const files = readdirSync(dir).filter(name => name.endsWith('.json'))

test('there are real samples to check', () => {
  assert.ok(files.includes('japan-2027-03.trip.json'))
})

for (const name of files) {
  test(`${name} imports with no errors or warnings`, () => {
    const result = readTripText(readFileSync(new URL(name, dir), 'utf8'))
    assert.equal(result.fatal, null)
    const problems = result.issues.filter(issue => issue.level === 'error' || issue.level === 'warning')
    assert.deepEqual(problems, [])
    for (const entry of result.doc.review) {
      assert.ok(findRef(result.doc, entry.ref), `review ref ${entry.ref} points to something`)
    }
  })
}

test('the Kyoto–Osaka sample is read as the plan says', () => {
  const { doc } = readTripText(readFileSync(new URL('japan-2027-03.trip.json', dir), 'utf8'))
  const summary = summarize(doc)
  assert.equal(summary.startDate, '2027-03-18')
  assert.equal(summary.nights, 3)
  assert.equal(summary.days, 4)
  assert.equal(summary.bookings, 8)
  assert.equal(summary.guides, 6)
  assert.equal(summary.review, 16)
  assert.deepEqual(doc.bookings.map(b => b.type), ['flight', 'flight', 'lodging', 'lodging', 'train', 'pass', 'train', 'train'])
  // Converted before `decided` existed: every booking counts as decided
  assert.ok(doc.bookings.every(b => b.decided))
  // No purchase deadlines and unknown flight purchases: the review screen asks for them
  const gaps = findGaps(doc)
  assert.ok(gaps.some(g => g.ref === 'b1' && g.kind === 'status'))
  assert.ok(gaps.some(g => g.ref === 'b5' && g.field.join('.') === 'purchase.deadline'))
})

test('the Jeju sample keeps undecided lodging and the A/B day plans', () => {
  const name = files.find(file => file.startsWith('jeju'))
  if (!name) return
  const { doc } = readTripText(readFileSync(new URL(name, dir), 'utf8'))
  assert.equal(summarize(doc).undecided, 2)
  const day2 = doc.days[1]
  assert.deepEqual(day2.options.map(o => o.id), ['a', 'b'])
  assert.ok(day2.items.some(i => i.option === 'a') && day2.items.some(i => i.option === 'b'))
  assert.ok(findRef(doc, 'trip'))
})
