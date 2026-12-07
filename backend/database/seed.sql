INSERT IGNORE INTO songs (
  id,
  title,
  artist,
  genre,
  bpm,
  duration,
  source_type,
  audio_url,
  spotify_url,
  color
)
VALUES
  (
    1,
    'Electric Dreams',
    'Nova Pulse',
    'Electronic',
    128,
    18,
    'synth',
    'synth:128',
    NULL,
    'linear-gradient(135deg, #64d7ff, #4355c8 58%, #d449a0)'
  ),
  (
    2,
    'After Midnight',
    'Lunar Echo',
    'Lo-fi',
    92,
    18,
    'synth',
    'synth:92',
    NULL,
    'linear-gradient(135deg, #f19b44, #39b9a7 55%, #24376f)'
  ),
  (
    3,
    'Silent Motion',
    'Ari Lane',
    'Piano',
    110,
    18,
    'synth',
    'synth:110',
    NULL,
    'linear-gradient(135deg, #9b1e31, #3b1220 60%, #e55b78)'
  ),
  (
    4,
    'Neon Skyline',
    'Future Youth',
    'Pop',
    120,
    18,
    'synth',
    'synth:120',
    NULL,
    'linear-gradient(135deg, #7e4ab0, #f08956 58%, #29184e)'
  ),
  (
    5,
    'Five Signals',
    'White Lines',
    'Electronic',
    136,
    18,
    'synth',
    'synth:136',
    NULL,
    'linear-gradient(135deg, #4454d5, #ee8c9f 52%, #1f265d)'
  );

INSERT INTO songs (
  title,
  artist,
  genre,
  bpm,
  duration,
  source_type,
  audio_url,
  spotify_url,
  cover_url,
  color
)
SELECT
  'SUPER CAR',
  'Sơn Tùng M-TP',
  'Pop',
  120,
  0,
  'spotify',
  NULL,
  'https://open.spotify.com/track/09tAAWWRoH4Q4fJZdwAFNr?si=59bb92824fb64370',
  'https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e02fdecc480169adcc0fddeea54',
  'linear-gradient(135deg, #1db954, #121212)'
WHERE NOT EXISTS (
  SELECT 1
  FROM songs
  WHERE spotify_url =
    'https://open.spotify.com/track/09tAAWWRoH4Q4fJZdwAFNr?si=59bb92824fb64370'
);

UPDATE songs
SET title = 'SUPERCAR',
    artist = 'Sơn Tùng M-TP',
    cover_url = 'https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e02fdecc480169adcc0fddeea54'
WHERE spotify_url =
  'https://open.spotify.com/track/09tAAWWRoH4Q4fJZdwAFNr?si=59bb92824fb64370';


INSERT INTO songs (
  title,
  artist,
  genre,
  bpm,
  duration,
  source_type,
  audio_url,
  spotify_url,
  cover_url,
  color
)
SELECT
  'Beauty And A Beat',
  'Justin Bieber, Nicki Minaj',
  'Pop',
  120,
  0,
  'spotify',
  NULL,
  'https://open.spotify.com/track/6QFCMUUq1T2Vf5sFUXcuQ7',
  'https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e02f1d02a6cec967f8b6b78f76e',
  'linear-gradient(135deg, #1db954, #121212)'
WHERE NOT EXISTS (
  SELECT 1
  FROM songs
  WHERE spotify_url =
    'https://open.spotify.com/track/6QFCMUUq1T2Vf5sFUXcuQ7'
);

UPDATE songs
SET title = 'Beauty And A Beat',
    artist = 'Justin Bieber, Nicki Minaj',
    cover_url = 'https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e02f1d02a6cec967f8b6b78f76e'
WHERE spotify_url =
  'https://open.spotify.com/track/6QFCMUUq1T2Vf5sFUXcuQ7';
