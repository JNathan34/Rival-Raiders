CREATE TABLE push_devices (
  endpoint TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  session_hash TEXT NOT NULL REFERENCES google_sessions(token_hash) ON DELETE CASCADE,
  subscription TEXT NOT NULL,
  prefs INTEGER NOT NULL CHECK(prefs BETWEEN 1 AND 7),
  enabled_at INTEGER NOT NULL
);
CREATE INDEX push_devices_player ON push_devices(player_id);
CREATE INDEX push_devices_session ON push_devices(session_hash);
CREATE TABLE push_deliveries (
  endpoint TEXT NOT NULL REFERENCES push_devices(endpoint) ON DELETE CASCADE,
  event_id TEXT NOT NULL,
  category INTEGER NOT NULL,
  event_at INTEGER NOT NULL,
  next_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  delivered INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(endpoint,event_id)
);
CREATE INDEX push_deliveries_due ON push_deliveries(delivered,next_at);

CREATE VIEW push_timer_jobs AS
 SELECT p.id player_id,
  CASE json_extract(grouping.value,'$.kind')
   WHEN 'b' THEN 'b:' || json_extract(j.value,'$.id')
   WHEN 'l' THEN 'l:' || json_extract(j.value,'$.berth')
   ELSE json_extract(grouping.value,'$.kind')
  END job,
  CASE WHEN json_extract(grouping.value,'$.kind') IN ('b','l')
   THEN json_extract(j.value,'$.buildEndsAt') ELSE json_extract(j.value,'$.endsAt') END due,
  json_extract(grouping.value,'$.category') category
 FROM players p
 JOIN json_each(json_array(
  json_object('kind','b','category',1,'jobs',json_extract(p.village,'$.buildings')),
  json_object('kind','l','category',1,'jobs',json_extract(p.village,'$.landingCraft')),
  json_object('kind','g','category',1,'jobs',json_array(json_object('endsAt',json_extract(p.village,'$.gunboat.buildEndsAt')))),
  json_object('kind','r:t','category',2,'jobs',json_array(json_extract(p.village,'$.troopResearch'))),
  json_object('kind','r:d','category',2,'jobs',json_array(json_extract(p.village,'$.defenseResearch'))),
  json_object('kind','r:a','category',2,'jobs',json_array(json_extract(p.village,'$.gunboat.abilityResearch')))
 )) grouping
 JOIN json_each(json_extract(grouping.value,'$.jobs')) j
 WHERE j.type='object';

-- Retain due jobs before a subsequent save clears completed work. Jobs
-- cancelled/finished early are not reported as ordinary timer completions.
CREATE TRIGGER push_capture_completed BEFORE UPDATE OF village ON players
WHEN OLD.village <> NEW.village AND EXISTS (SELECT 1 FROM push_devices WHERE player_id=OLD.id)
BEGIN
 INSERT OR IGNORE INTO push_deliveries(endpoint,event_id,category,event_at,next_at)
 SELECT d.endpoint,j.job || ':' || j.due,j.category,j.due,j.due
 FROM push_devices d JOIN push_timer_jobs j ON j.player_id=d.player_id
 WHERE d.player_id=OLD.id AND (d.prefs & j.category)>0
   AND typeof(j.due)='integer' AND j.due >= d.enabled_at
   AND j.due BETWEEN unixepoch()*1000-1800000 AND unixepoch()*1000+999;
END;

-- Only accepted server settlements update this pointer; raid starts and
-- client-submitted village JSON cannot create notifications for another player.
CREATE TRIGGER push_capture_raid AFTER UPDATE OF last_defense_id ON players
WHEN NEW.last_defense_id IS NOT NULL AND NEW.last_defense_id IS NOT OLD.last_defense_id
BEGIN
 INSERT OR IGNORE INTO push_deliveries(endpoint,event_id,category,event_at,next_at)
 SELECT endpoint,'raid:' || NEW.last_defense_id,4,unixepoch()*1000,unixepoch()*1000
 FROM push_devices WHERE player_id=NEW.id AND (prefs & 4)>0;
END;
