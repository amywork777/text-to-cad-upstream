import { describe, expect, it } from 'vitest';
import { STUDIO_ISSUES, studioIssueUrl } from './studioIssue';

const about = { studioVersion: '0.1.21', textToCadVersion: '0.11.25', platform: 'darwin' };
const read = (link: string) => new URL(link).searchParams;

describe('studioIssueUrl', () => {
  it("opens a new issue on Studio's tracker with the version, the OS and the card's words", () => {
    const link = studioIssueUrl({ title: 'The model did not load', message: 'The engine stopped.', reason: 'Traceback: boom', file: 'bracket.py' }, about);
    expect(link.startsWith(`${STUDIO_ISSUES}?`)).toBe(true);
    const query = read(link);
    expect(query.get('title')).toBe('Issue: The model did not load');
    expect(query.get('labels')).toBe('bug');
    const body = query.get('body')!;
    for (const line of ['Studio: 0.1.21', 'text-to-cad: 0.11.25', 'OS: macOS', 'File: bracket.py', 'The engine stopped.', 'Traceback: boom']) {
      expect(body).toContain(line);
    }
  });

  it('names the OS the frame runs on and an unknown Studio version as such', () => {
    const body = read(studioIssueUrl({ title: 'x' }, { textToCadVersion: '0.11.25', platform: 'win32' })).get('body')!;
    expect(body).toContain('OS: Windows');
    expect(body).toContain('Studio: unknown');
  });

  it('cuts the longest parts so the link still opens', () => {
    const long = 'line of a traceback\n'.repeat(2000);
    const link = studioIssueUrl({ title: 'Build failed', reason: long, details: long }, about);
    expect(link.length).toBeLessThanOrEqual(7000);
    const body = read(link).get('body')!;
    expect(body).toContain('Studio: 0.1.21');
    expect(body).toContain('(cut to fit the link)');
  });
});
