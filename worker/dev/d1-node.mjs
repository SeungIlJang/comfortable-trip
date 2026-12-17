// 테스트와 개발 서버용: node:sqlite를 D1처럼 쓰게 해 주는 얇은 껍데기. 배포에는 쓰지 않는다.
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'

export function memoryD1() {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('../migrations/0001_rooms.sql', import.meta.url), 'utf8'))
  const statement = (sql, args = []) => ({
    bind: (...next) => statement(sql, next),
    first: async () => db.prepare(sql).get(...args) ?? null,
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } })
  })
  return { prepare: sql => statement(sql) }
}
