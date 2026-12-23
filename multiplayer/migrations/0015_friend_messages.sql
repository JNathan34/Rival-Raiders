CREATE TABLE friend_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  first_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  second_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 400),
  created_at INTEGER NOT NULL,
  UNIQUE (first_id, second_id, sender_id, request_id),
  CHECK (first_id < second_id),
  CHECK (sender_id IN (first_id, second_id))
);
CREATE INDEX friend_messages_conversation ON friend_messages (first_id, second_id, id DESC);
CREATE INDEX friend_messages_incoming ON friend_messages (first_id, second_id, sender_id, id DESC);

CREATE TABLE friend_chat_reads (
  first_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  second_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  reader_id TEXT NOT NULL,
  last_read_id INTEGER NOT NULL CHECK (last_read_id > 0),
  PRIMARY KEY (first_id, second_id, reader_id),
  CHECK (first_id < second_id),
  CHECK (reader_id IN (first_id, second_id))
);
