import { describe, expect, it } from 'vitest';
import { parseYouTubePlaylistId } from '../src/audio/YouTubeBridge';
import {
  CURATED_PLAYLIST_PRESETS,
  fetchPlaylistViaDataApi,
  parseIsoDurationSec,
  searchPlaylistsViaDataApi,
} from '../src/audio/YouTubePlaylist';
import { autoPickSubgenres } from '../src/data/jukebox';
import { GENRE_LIST } from '../src/data/genres';
import { SUBGENRES } from '../src/data/subgenres';
import { UPGRADES } from '../src/data/upgrades';
import { GameEngine } from '../src/game/GameEngine';
import type { SongTrack, UpgradeDefinition } from '../src/types/game';

function makeTrack(overrides: Partial<SongTrack> = {}): SongTrack {
  return {
    id: 'pt_track',
    title: 'Phase T Jam',
    artist: 'Tester',
    source: 'synth',
    bpm: 128,
    beatOffsetMs: 0,
    durationSec: 200,
    parentGenre: 'electronic',
    subgenres: ['acid'],
    ...overrides,
  };
}

describe('Phase T — YouTube Playlists, Auto-Picked Subgenres & Build Carry-Over', () => {
  it('parses YouTube & YouTube Music playlist IDs and rejects non-YouTube URLs', () => {
    expect(parseYouTubePlaylistId('https://music.youtube.com/playlist?list=OLAK5uy_k9fGabc12345')).toBe(
      'OLAK5uy_k9fGabc12345',
    );
    expect(parseYouTubePlaylistId('https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf')).toBe(
      'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf',
    );
    expect(parseYouTubePlaylistId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1234567890abcd')).toBe(
      'PL1234567890abcd',
    );
    expect(parseYouTubePlaylistId('PLabcdef123456')).toBe('PLabcdef123456');
    expect(parseYouTubePlaylistId('https://example.com/playlist?list=PL1234567890abcd')).toBeNull();
    expect(parseYouTubePlaylistId('not-a-playlist')).toBeNull();
  });

  it('parses ISO 8601 durations cleanly into clamped seconds', () => {
    expect(parseIsoDurationSec('PT3M45S')).toBe(225);
    expect(parseIsoDurationSec('PT1H2M5S')).toBe(1200);
    expect(parseIsoDurationSec('PT42S')).toBe(60);
    expect(parseIsoDurationSec('INVALID')).toBe(210);
  });

  it('fetches and classifies a playlist via YouTube Data API v3', async () => {
    const mockFetch: typeof fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/playlists?')) {
        return new Response(
          JSON.stringify({ items: [{ snippet: { title: 'Acid Rave Mix' } }] }),
          { status: 200 },
        );
      }
      if (url.includes('/playlistItems?')) {
        return new Response(
          JSON.stringify({
            items: [
              {
                contentDetails: { videoId: 'vid12345678' },
                snippet: {
                  title: 'Acid Rain 303',
                  videoOwnerChannelTitle: 'DJ Test - Topic',
                  thumbnails: { high: { url: 'https://i.ytimg.com/vi/vid12345678/hqdefault.jpg' } },
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/videos?')) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'vid12345678',
                contentDetails: { duration: 'PT4M10S' },
                snippet: {
                  title: 'Acid Rain 303',
                  channelTitle: 'DJ Test',
                  tags: ['acid techno', '303'],
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;

    const res = await fetchPlaylistViaDataApi('PL1234567890abcd', 'fake-key', 50, mockFetch);
    expect(res.title).toBe('Acid Rave Mix');
    expect(res.tracks).toHaveLength(1);
    expect(res.tracks[0].youtubeId).toBe('vid12345678');
    expect(res.tracks[0].durationSec).toBe(250);
    expect(res.tracks[0].subgenres.length).toBeGreaterThanOrEqual(1);
    expect(res.tracks[0].subgenres).toContain('acid');
  });

  it('searches playlists via YouTube Data API v3', async () => {
    const mockFetch: typeof fetch = (async () =>
      new Response(
        JSON.stringify({
          items: [
            {
              id: { playlistId: 'PLsearch12345' },
              snippet: {
                title: 'Synthwave Night Drive',
                channelTitle: 'Retro FM',
                thumbnails: { medium: { url: 'https://i.ytimg.com/vi/abc/mqdefault.jpg' } },
              },
            },
          ],
        }),
        { status: 200 },
      )) as unknown as typeof fetch;

    const hits = await searchPlaylistsViaDataApi('synthwave', 'fake-key', 5, mockFetch);
    expect(hits).toHaveLength(1);
    expect(hits[0].playlistId).toBe('PLsearch12345');
    expect(hits[0].title).toBe('Synthwave Night Drive');
  });

  it('autoPickSubgenres is deterministic and always returns 1-2 valid SubgenreIds', () => {
    const a = autoPickSubgenres('Neon Midnight Run', 'Kavinsky', 'synthwave', [], 118);
    const b = autoPickSubgenres('Neon Midnight Run', 'Kavinsky', 'synthwave', [], 118);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThanOrEqual(1);
    expect(a.length).toBeLessThanOrEqual(2);

    for (const g of GENRE_LIST.slice(0, 30)) {
      const subs = autoPickSubgenres('Test Track', 'Test Artist', g.id);
      expect(subs.length).toBeGreaterThanOrEqual(1);
      expect(subs.length).toBeLessThanOrEqual(2);
      expect(new Set(subs).size).toBe(subs.length);
      for (const s of subs) {
        expect(SUBGENRES[s]).toBeDefined();
      }
    }
  });

  it('provides valid curated multi-song playlist presets', () => {
    expect(CURATED_PLAYLIST_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const preset of CURATED_PLAYLIST_PRESETS) {
      expect(preset.tracks.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('carries player build, upgrades, score, synergies, and +25% HP heal across playlist songs', () => {
    const e1 = new GameEngine({ track: makeTrack(), seed: 42 });
    e1.start();
    const byId = (id: string) => UPGRADES.find((u) => u.id === id) as UpgradeDefinition;
    const internals = e1 as unknown as {
      pendingChoices: UpgradeDefinition[];
      status: string;
      score: number;
      player: { hp: number; maxHp: number; level: number };
    };
    internals.status = 'LEVEL_UP';
    internals.pendingChoices = [byId('hot_stylus')];
    expect(e1.chooseUpgrade('hot_stylus')).toBe(true);
    internals.status = 'LEVEL_UP';
    internals.pendingChoices = [byId('gold_record')];
    expect(e1.chooseUpgrade('gold_record')).toBe(true);
    internals.score = 12345;
    internals.player.hp = Math.floor(internals.player.maxHp * 0.4);

    const carry = e1.exportCarryOver();
    expect(carry.activeUpgrades.hot_stylus).toBe(1);
    expect(carry.activeUpgrades.gold_record).toBe(1);
    expect(carry.score).toBe(12345);

    const e2 = new GameEngine({
      track: makeTrack({ id: 'pt_next', parentGenre: 'metal', subgenres: ['thrash'] }),
      seed: 99,
      carryOver: carry,
    });
    e2.start();
    const snap2 = e2.getSnapshot();
    expect(snap2.score).toBe(12345);
    expect(snap2.activeUpgrades.hot_stylus).toBe(1);
    expect(snap2.activeUpgrades.gold_record).toBe(1);
    expect(snap2.activeSynergies).toContain('superheated_master');
    expect(snap2.player.hp).toBeGreaterThan(carry.hp);
    expect(snap2.rerollsLeft).toBe(carry.rerollsLeft + 1);
  });
});
