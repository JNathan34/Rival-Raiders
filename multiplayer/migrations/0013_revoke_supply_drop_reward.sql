CREATE TABLE reward_code_revocations (
  player_id TEXT NOT NULL,
  code TEXT NOT NULL,
  amounts TEXT NOT NULL CHECK (json_valid(amounts) AND json_type(amounts) = 'object'),
  revision_before INTEGER NOT NULL,
  PRIMARY KEY (player_id, code),
  FOREIGN KEY (player_id, code) REFERENCES reward_code_claims(player_id, code) ON DELETE CASCADE
);

INSERT INTO reward_code_revocations (player_id, code, amounts, revision_before)
SELECT claim.player_id, claim.code, json_object(
  'gold', min(json_extract(player.village, '$.res.gold'), json_extract(claim.rewards, '$.gold')),
  'wood', min(json_extract(player.village, '$.res.wood'), json_extract(claim.rewards, '$.wood')),
  'stone', min(json_extract(player.village, '$.res.stone'), json_extract(claim.rewards, '$.stone')),
  'iron', min(json_extract(player.village, '$.res.iron'), json_extract(claim.rewards, '$.iron')),
  'wheat', min(json_extract(player.village, '$.res.wheat'), json_extract(claim.rewards, '$.wheat')),
  'gems', min(json_extract(player.village, '$.res.gems'), json_extract(claim.rewards, '$.gems'))
), player.revision
FROM reward_code_claims AS claim JOIN players AS player ON player.id = claim.player_id
WHERE claim.code = 'SUPPLY100K';

UPDATE players AS player
SET village = json_remove(json_set(player.village,
    '$.res.gold', json_extract(player.village, '$.res.gold') - json_extract(revocation.amounts, '$.gold'),
    '$.res.wood', json_extract(player.village, '$.res.wood') - json_extract(revocation.amounts, '$.wood'),
    '$.res.stone', json_extract(player.village, '$.res.stone') - json_extract(revocation.amounts, '$.stone'),
    '$.res.iron', json_extract(player.village, '$.res.iron') - json_extract(revocation.amounts, '$.iron'),
    '$.res.wheat', json_extract(player.village, '$.res.wheat') - json_extract(revocation.amounts, '$.wheat'),
    '$.res.gems', json_extract(player.village, '$.res.gems') - json_extract(revocation.amounts, '$.gems')
  ), '$.cloudWrite'), revision = player.revision + 1
FROM reward_code_revocations AS revocation
WHERE revocation.code = 'SUPPLY100K' AND revocation.player_id = player.id
  AND revocation.revision_before = player.revision;
