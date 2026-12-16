// 가이드 진행 계산. 순수 함수.
export function guideProgress(guide, doneIds = []) {
  const done = new Set(doneIds)
  const steps = guide.steps.map(step => ({ step, done: done.has(step.id) }))
  const count = steps.filter(entry => entry.done).length
  const firstOpen = steps.findIndex(entry => !entry.done)
  return { steps, count, total: steps.length, complete: steps.length > 0 && count === steps.length, resumeAt: firstOpen === -1 ? 0 : firstOpen }
}
