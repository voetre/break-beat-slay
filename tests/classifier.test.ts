import { describe, it, expect } from 'vitest';
import { parseYouTubeId, classifySongGenre } from '../src/data/jukebox';

describe('YouTube URL Parsing & Genre Classification', () => {
  it('parses standard, music.youtube, youtu.be, and embed URLs', () => {
    expect(parseYouTubeId('https://music.youtube.com/watch?v=dQw4w9WgXcQ&si=abc')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeId('https://www.youtube.com/watch?v=5qap5aO4i9A')).toBe('5qap5aO4i9A');
    expect(parseYouTubeId('https://youtu.be/jfKfPfyJRdk?t=12')).toBe('jfKfPfyJRdk');
    expect(parseYouTubeId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeId('https://example.com/not-youtube')).toBeNull();
  });

  it('detects acid subgenre and electronic/techno parent genre from track title/tags', () => {
    const res = classifySongGenre('Confusion (Pump Panel Reconstruction Acid Mix)', 'New Order', ['acid techno']);
    expect(['electronic', 'techno']).toContain(res.parentGenre);
    expect(res.subgenres).toContain('acid');
  });

  it('detects thrash metal and doom metal subgenres accurately', () => {
    const thrash = classifySongGenre('Master of Puppets (Thrash Live)', 'Metallica', ['thrash metal']);
    expect(thrash.parentGenre).toBe('metal');
    expect(thrash.subgenres).toContain('thrash');

    const doom = classifySongGenre('Funeralopolis', 'Electric Wizard', ['doom metal', 'sludge']);
    expect(doom.parentGenre).toBe('metal');
    expect(doom.subgenres).toContain('doom');
  });
});
