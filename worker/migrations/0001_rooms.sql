-- 같이 쓰는 여행 한 건 = 방 하나.
-- data는 기기에서 암호화한 글(서버는 내용을 읽을 수 없다). token_hash는 쓰기 권한 확인용.
CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  rev INTEGER NOT NULL,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rooms_updated_at ON rooms(updated_at);
