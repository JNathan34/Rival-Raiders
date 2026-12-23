"""Exercise additive migration without any external send or account."""
import json
import pathlib
import sqlite3
import time
root = pathlib.Path(__file__).resolve().parents[1]
db = sqlite3.connect(':memory:')
db.execute('PRAGMA foreign_keys=ON')
db.executescript("""
CREATE TABLE players(id TEXT PRIMARY KEY,village TEXT NOT NULL,last_defense_id INTEGER);
CREATE TABLE google_sessions(token_hash TEXT PRIMARY KEY,player_id TEXT NOT NULL REFERENCES players(id),expires_at INTEGER);
""")
db.executescript((root/'multiplayer/migrations/0027_web_push.sql').read_text())
t = int(time.time()) * 1000
save = {'buildings': [{'id':'build','buildEndsAt':t}, {'id':'future','buildEndsAt':t+60000}], 'troopResearch':{'endsAt':t}}
for owner in ('a','b'):
 db.execute('INSERT INTO players VALUES(?,?,NULL)', (owner,json.dumps(save)))
 db.execute('INSERT INTO google_sessions VALUES(?,?,?)', ('session-'+owner,owner,t+600000))
db.execute("INSERT INTO push_devices VALUES('alpha','a','session-a','{}',7,?)", (t-1000,))
db.execute("INSERT INTO push_devices VALUES('beta','b','session-b','{}',4,?)", (t-1000,))
db.execute("UPDATE players SET village='{}' WHERE id IN ('a','b')")
db.execute("UPDATE players SET last_defense_id=10 WHERE id='a'")
db.execute("UPDATE players SET last_defense_id=10 WHERE id='a'")
rows=db.execute('SELECT endpoint,category FROM push_deliveries ORDER BY category').fetchall()
assert rows==[('alpha',1),('alpha',2),('alpha',4)], rows
db.execute("DELETE FROM google_sessions WHERE token_hash='session-a'")
assert db.execute("SELECT COUNT(*) FROM push_deliveries").fetchone()==(0,)
assert db.execute("SELECT endpoint FROM push_devices").fetchall()==[('beta',)]
print('Push migration tests passed: category opt-in, due timer capture, recipient isolation, raid dedupe, referral cleanup.')
