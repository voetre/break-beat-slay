import type { ParentGenreId, SongTrack } from '../types/game';
import { CURATED_TRACKS, classifySongGenre } from '../data/jukebox';
import {
  cleanSongTitle,
  fetchPlaylistVideoIdsViaIframe,
  fetchYouTubeMetadata,
} from './YouTubeBridge';

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';
const DEFAULT_DURATION_SEC = 210;
const MIN_DURATION_SEC = 60;
const MAX_DURATION_SEC = 1200;

export interface PlaylistResolveResult {
  title: string;
  tracks: SongTrack[];
  method: 'data_api' | 'iframe_oembed';
}

export interface PlaylistSearchHit {
  playlistId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl?: string;
}

export interface CuratedPlaylistPreset {
  id: string;
  name: string;
  icon: string;
  description: string;
  tracks: SongTrack[];
}

/**
 * Parses a YouTube ISO 8601 duration (e.g. `PT3M45S`, `PT1H2M5S`, `PT42S`) into seconds,
 * clamped to `[60, 1200]`, with a fallback of `210`.
 */
export function parseIsoDurationSec(iso: string): number {
  if (typeof iso !== 'string') return DEFAULT_DURATION_SEC;
  const match = iso.trim().match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);
  if (!match) return DEFAULT_DURATION_SEC;

  const days = match[1] ? Number(match[1]) : 0;
  const hours = match[2] ? Number(match[2]) : 0;
  const minutes = match[3] ? Number(match[3]) : 0;
  const seconds = match[4] ? Number(match[4]) : 0;

  const total = days * 86400 + hours * 3600 + minutes * 60 + seconds;
  if (!Number.isFinite(total) || total <= 0) return DEFAULT_DURATION_SEC;

  return Math.max(MIN_DURATION_SEC, Math.min(MAX_DURATION_SEC, Math.round(total)));
}

function cleanChannelTitle(author: string): string {
  return author.replace(/\s*-\s*Topic$/i, '').trim() || 'Unknown Artist';
}

function pickThumbnailUrl(thumbnails: unknown): string | undefined {
  if (!thumbnails || typeof thumbnails !== 'object') return undefined;
  const t = thumbnails as Record<string, { url?: unknown } | undefined>;
  for (const key of ['medium', 'high', 'default', 'standard', 'maxres']) {
    const url = t[key]?.url;
    if (typeof url === 'string' && url) return url;
  }
  return undefined;
}

async function fetchApiJson(url: string, fetchImpl: typeof fetch): Promise<Record<string, unknown>> {
  const res = await fetchImpl(url);
  if (!res.ok) {
    throw new Error(`YouTube Data API error (HTTP ${res.status})`);
  }
  return (await res.json()) as Record<string, unknown>;
}

/**
 * Fetches a playlist's title and tracks using the YouTube Data API v3.
 */
export async function fetchPlaylistViaDataApi(
  playlistId: string,
  apiKey: string,
  maxItems = 50,
  fetchImpl: typeof fetch = fetch,
): Promise<{ title: string; tracks: SongTrack[] }> {
  const key = apiKey.trim();
  if (!key) throw new Error('YouTube Data API key is required');

  const limit = Math.max(1, Math.min(50, Math.floor(maxItems)));

  const [playlistData, itemsData] = await Promise.all([
    fetchApiJson(
      `${YT_API_BASE}/playlists?part=snippet&id=${encodeURIComponent(playlistId)}&key=${encodeURIComponent(key)}`,
      fetchImpl,
    ),
    fetchApiJson(
      `${YT_API_BASE}/playlistItems?part=snippet,contentDetails&maxResults=${limit}&playlistId=${encodeURIComponent(playlistId)}&key=${encodeURIComponent(key)}`,
      fetchImpl,
    ),
  ]);

  const playlistItems = Array.isArray(playlistData.items) ? playlistData.items : [];
  const firstPlaylist = playlistItems[0] as { snippet?: { title?: unknown } } | undefined;
  const playlistTitle =
    typeof firstPlaylist?.snippet?.title === 'string' && firstPlaylist.snippet.title.trim()
      ? firstPlaylist.snippet.title.trim()
      : 'YouTube Playlist';

  const rawItems = Array.isArray(itemsData.items) ? itemsData.items : [];
  const videoIds: string[] = [];
  const itemFallback = new Map<string, { title: string; author: string }>();

  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as {
      snippet?: {
        title?: unknown;
        videoOwnerChannelTitle?: unknown;
        channelTitle?: unknown;
        resourceId?: { videoId?: unknown };
      };
      contentDetails?: { videoId?: unknown };
    };
    const vid =
      typeof rec.contentDetails?.videoId === 'string'
        ? rec.contentDetails.videoId
        : typeof rec.snippet?.resourceId?.videoId === 'string'
          ? rec.snippet.resourceId.videoId
          : '';
    if (!vid) continue;
    const title = typeof rec.snippet?.title === 'string' ? rec.snippet.title : '';
    if (title === 'Deleted video' || title === 'Private video') continue;
    if (!itemFallback.has(vid)) {
      videoIds.push(vid);
      itemFallback.set(vid, {
        title: title || 'Unknown Track',
        author: cleanChannelTitle(
          typeof rec.snippet?.videoOwnerChannelTitle === 'string'
            ? rec.snippet.videoOwnerChannelTitle
            : typeof rec.snippet?.channelTitle === 'string'
              ? rec.snippet.channelTitle
              : 'Unknown Artist',
        ),
      });
    }
  }

  if (videoIds.length === 0) {
    return { title: playlistTitle, tracks: [] };
  }

  const videosData = await fetchApiJson(
    `${YT_API_BASE}/videos?part=snippet,contentDetails&id=${encodeURIComponent(videoIds.join(','))}&key=${encodeURIComponent(key)}`,
    fetchImpl,
  );

  const videoMap = new Map<
    string,
    { title: string; author: string; tags: string[]; durationSec: number }
  >();
  const videoRows = Array.isArray(videosData.items) ? videosData.items : [];
  for (const row of videoRows) {
    if (!row || typeof row !== 'object') continue;
    const v = row as {
      id?: unknown;
      snippet?: {
        title?: unknown;
        channelTitle?: unknown;
        tags?: unknown;
        thumbnails?: unknown;
      };
      contentDetails?: { duration?: unknown };
    };
    if (typeof v.id !== 'string' || !v.id) continue;
    const title = typeof v.snippet?.title === 'string' ? v.snippet.title : 'Unknown Track';
    const author = cleanChannelTitle(
      typeof v.snippet?.channelTitle === 'string' ? v.snippet.channelTitle : 'Unknown Artist',
    );
    const tags = Array.isArray(v.snippet?.tags)
      ? v.snippet.tags.filter((t): t is string => typeof t === 'string')
      : [];
    const durationSec =
      typeof v.contentDetails?.duration === 'string'
        ? parseIsoDurationSec(v.contentDetails.duration)
        : DEFAULT_DURATION_SEC;
    // Keep reference to thumbnail helper clean in case consumers inspect metadata later.
    void pickThumbnailUrl(v.snippet?.thumbnails);
    videoMap.set(v.id, { title, author, tags, durationSec });
  }

  const tracks: SongTrack[] = [];
  for (const videoId of videoIds) {
    const info = videoMap.get(videoId);
    const fb = itemFallback.get(videoId);
    const rawTitle = info?.title ?? fb?.title ?? 'Unknown Track';
    const author = info?.author ?? fb?.author ?? 'Unknown Artist';
    const tags = info?.tags ?? [];
    const cleanedTitle = cleanSongTitle(rawTitle) || rawTitle;
    const classified = classifySongGenre(cleanedTitle, author, tags);

    tracks.push({
      id: `yt_${videoId}`,
      title: rawTitle,
      artist: author,
      source: 'youtube',
      youtubeId: videoId,
      bpm: classified.suggestedBpm,
      beatOffsetMs: 0,
      durationSec: info?.durationSec ?? DEFAULT_DURATION_SEC,
      parentGenre: classified.parentGenre,
      subgenres: classified.subgenres,
    });
  }

  return { title: playlistTitle, tracks };
}

/**
 * Searches YouTube playlists via the YouTube Data API v3.
 */
export async function searchPlaylistsViaDataApi(
  query: string,
  apiKey: string,
  maxResults = 8,
  fetchImpl: typeof fetch = fetch,
): Promise<PlaylistSearchHit[]> {
  const q = query.trim();
  const key = apiKey.trim();
  if (!q) return [];
  if (!key) throw new Error('YouTube Data API key is required');

  const limit = Math.max(1, Math.min(25, Math.floor(maxResults)));
  const data = await fetchApiJson(
    `${YT_API_BASE}/search?part=snippet&type=playlist&maxResults=${limit}&q=${encodeURIComponent(q)}&key=${encodeURIComponent(key)}`,
    fetchImpl,
  );

  const items = Array.isArray(data.items) ? data.items : [];
  const hits: PlaylistSearchHit[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as {
      id?: { playlistId?: unknown };
      snippet?: {
        title?: unknown;
        channelTitle?: unknown;
        thumbnails?: unknown;
      };
    };
    const playlistId = typeof rec.id?.playlistId === 'string' ? rec.id.playlistId : '';
    if (!playlistId) continue;
    hits.push({
      playlistId,
      title: typeof rec.snippet?.title === 'string' ? rec.snippet.title : 'Untitled Playlist',
      channelTitle:
        typeof rec.snippet?.channelTitle === 'string' ? rec.snippet.channelTitle : 'Unknown',
      thumbnailUrl: pickThumbnailUrl(rec.snippet?.thumbnails),
    });
  }
  return hits;
}

/**
 * Resolves a YouTube playlist into `SongTrack[]`.
 * Uses the Data API v3 when `opts.apiKey` is provided; otherwise falls back to
 * loading video IDs via a hidden IFrame player and resolving metadata in batches.
 */
export async function resolvePlaylistTracks(
  playlistId: string,
  opts?: { apiKey?: string; maxInitialResolve?: number; fetchImpl?: typeof fetch },
): Promise<PlaylistResolveResult> {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const apiKey = opts?.apiKey?.trim();

  if (apiKey) {
    const { title, tracks } = await fetchPlaylistViaDataApi(
      playlistId,
      apiKey,
      opts?.maxInitialResolve ?? 50,
      fetchImpl,
    );
    return { title, tracks, method: 'data_api' };
  }

  const maxInitial = Math.max(1, opts?.maxInitialResolve ?? 25);
  const allIds = await fetchPlaylistVideoIdsViaIframe(playlistId);
  const targetIds = allIds.slice(0, maxInitial);
  const tracks: SongTrack[] = [];

  const BATCH_SIZE = 4;
  for (let i = 0; i < targetIds.length; i += BATCH_SIZE) {
    const batch = targetIds.slice(i, i + BATCH_SIZE);
    const resolved = await Promise.all(
      batch.map(async (videoId): Promise<SongTrack | null> => {
        try {
          const meta = await fetchYouTubeMetadata(videoId, { includeGenre: true, fetchImpl });
          const tags: string[] = [];
          if (meta.primaryGenreName) tags.push(meta.primaryGenreName);
          if (meta.parentGenreGuess) tags.push(meta.parentGenreGuess);
          const classified = classifySongGenre(cleanSongTitle(meta.title), meta.author, tags);
          return {
            id: `yt_${videoId}`,
            title: meta.title,
            artist: meta.author,
            source: 'youtube',
            youtubeId: videoId,
            bpm: classified.suggestedBpm,
            beatOffsetMs: 0,
            durationSec: DEFAULT_DURATION_SEC,
            parentGenre: classified.parentGenre,
            subgenres: classified.subgenres,
          };
        } catch {
          return null;
        }
      }),
    );
    for (const track of resolved) {
      if (track) tracks.push(track);
    }
  }

  return {
    title: `YouTube Playlist (${playlistId.slice(0, 12)})`,
    tracks,
    method: 'iframe_oembed',
  };
}

function pickCuratedByGenres(genres: ParentGenreId[]): SongTrack[] {
  const picked: SongTrack[] = [];
  for (const genre of genres) {
    const match = CURATED_TRACKS.find((t) => t.parentGenre === genre);
    if (match) picked.push(match);
  }
  return picked;
}

export const CURATED_PLAYLIST_PRESETS: CuratedPlaylistPreset[] = [
  {
    id: 'preset_neon_rave',
    name: 'Neon Rave Setlist',
    icon: '⚡',
    description: 'High-voltage electronics, synthwave drives, acid 303s, and gabber drops.',
    tracks: pickCuratedByGenres(['electronic', 'synthwave', 'acid_techno', 'gabber', 'future_bass']),
  },
  {
    id: 'preset_global_groove',
    name: 'Global Groove Express',
    icon: '🌍',
    description: 'A world tour of cumbia bounce, amapiano log drums, afrobeat, koto, and bossa.',
    tracks: pickCuratedByGenres(['cumbia', 'amapiano', 'afrobeat', 'koto', 'bossa']),
  },
  {
    id: 'preset_shred_bass',
    name: 'Shred & Bass Arena',
    icon: '🔥',
    description: 'Relentless riffing and heavy low-end across metal, dubstep, and drum & bass.',
    tracks: pickCuratedByGenres(['metal', 'power_metal', 'thrash_metal', 'dubstep', 'dnb']),
  },
  {
    id: 'preset_late_night_synth',
    name: 'Late-Night Synth Lounge',
    icon: '🌙',
    description: 'After-hours lo-fi grooves, city pop sheen, dreampop haze, chillwave, and jazz.',
    tracks: pickCuratedByGenres(['lofi', 'citypop', 'dreampop', 'chillwave', 'jazz']),
  },
];
