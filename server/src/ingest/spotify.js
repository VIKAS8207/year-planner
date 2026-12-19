import { parseCsv } from './csv.js';

// Spotify has shipped two export generations. Both record when a play ENDED.
//  old: StreamingHistory*.json/csv  { endTime: "2026-03-04 21:15", artistName, trackName, msPlayed }
//  new: Streaming_History_Audio*.json / endsong_*.json  { ts, ms_played, master_metadata_*, spotify_track_uri }
const isNew = (r) => r && 'ts' in r && 'ms_played' in r;
const isOld = (r) => r && 'endTime' in r && 'msPlayed' in r;

export const looksLikeSpotify = (rows) => Array.isArray(rows) && rows.length > 0 && (isNew(rows[0]) || isOld(rows[0]));

function normalise(r) {
  if (isNew(r)) {
    return {
      ts: new Date(r.ts), track: r.master_metadata_track_name, artist: r.master_metadata_album_artist_name,
      album: r.master_metadata_album_album_name || '', msPlayed: Number(r.ms_played),
      trackId: (r.spotify_track_uri || '').replace('spotify:track:', ''),
    };
  }
  return {
    ts: new Date(`${String(r.endTime).replace(' ', 'T')}Z`), track: r.trackName, artist: r.artistName,
    album: '', msPlayed: Number(r.msPlayed), trackId: '',
  };
}

// Rows -> Listening docs. Podcasts/episodes (no track name) and malformed rows are dropped.
export function parseSpotifyRows(rows) {
  const out = [];
  for (const r of rows) {
    const l = normalise(r);
    if (!l.track || !l.artist || Number.isNaN(l.ts.getTime()) || !Number.isFinite(l.msPlayed)) continue;
    out.push({ ...l, key: `${l.ts.toISOString()}|${l.trackId || `${l.artist}-${l.track}`}` });
  }
  return out;
}

export const parseSpotifyCsv = (text) => {
  const rows = parseCsv(text);
  if (!looksLikeSpotify(rows)) throw new Error('CSV is not a Spotify StreamingHistory export (expected endTime, artistName, trackName, msPlayed columns)');
  return parseSpotifyRows(rows);
};
