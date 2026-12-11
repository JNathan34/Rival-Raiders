ALTER TABLE player_profiles ADD COLUMN character_portrait TEXT
  CHECK (character_portrait IN ('rook', 'bram', 'knox', 'nyx', 'sage', 'valka', 'pip', 'talon',
    'kestrel', 'flint', 'mara', 'cove', 'skipper', 'riff', 'ink', 'clamp'));
