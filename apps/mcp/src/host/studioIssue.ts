// Studio's Report Issue (studio-base, not Jake's text-to-cad): an alert card's words as a new GitHub issue on
// Studio's own tracker, for the person to read and send. Nothing goes until they do: no picture, no upload.
// `ModelView.tsx` hands it to the viewer as `ViewerHost.reportIssue` in Studio's frame only.

export const STUDIO_ISSUES = 'https://github.com/amywork777/studio-download/issues/new';

/** Beyond this a browser or GitHub may refuse the link, so the longest parts give way first. */
const URL_BUDGET = 7000;

export interface StudioIssueAlert { title: string; message?: string; reason?: string; details?: string; file?: string }
export interface StudioIssueAbout { studioVersion?: string; textToCadVersion: string; platform: string }

const OS_NAMES: Record<string, string> = { darwin: 'macOS', win32: 'Windows', linux: 'Linux' };

function body(alert: StudioIssueAlert, about: StudioIssueAbout, details: string | undefined, reason: string | undefined): string {
  const lines = [
    'What were you doing when this happened?',
    '',
    '',
    '---',
    `Studio: ${about.studioVersion || 'unknown'}`,
    `text-to-cad: ${about.textToCadVersion}`,
    `OS: ${OS_NAMES[about.platform] ?? about.platform}`,
    '',
    `**${alert.title}**`,
  ];
  if (alert.file) lines.push(`File: ${alert.file}`);
  if (alert.message) lines.push('', alert.message);
  if (reason) lines.push('', '```', reason, '```');
  if (details) lines.push('', '<details><summary>Details</summary>', '', '```', details, '```', '', '</details>');
  return lines.join('\n');
}

function url(alert: StudioIssueAlert, text: string): string {
  const query = new URLSearchParams({ title: `Issue: ${alert.title}`, labels: 'bug', body: text });
  return `${STUDIO_ISSUES}?${query}`;
}

const cut = (text: string | undefined, length: number) =>
  text === undefined || text.length <= length ? text : `${text.slice(0, length)}\n… (cut to fit the link)`;

/** The new-issue link for an alert card's Report Issue: Studio's version, the OS and the card's words. */
export function studioIssueUrl(alert: StudioIssueAlert, about: StudioIssueAbout): string {
  for (const [details, reason] of [[Infinity, Infinity], [2000, Infinity], [0, 1500], [0, 400]] as const) {
    const link = url(alert, body(alert, about, details ? cut(alert.details, details) : undefined, cut(alert.reason, reason)));
    if (link.length <= URL_BUDGET) return link;
  }
  return url(alert, body({ title: alert.title.slice(0, 200), file: alert.file }, about, undefined, undefined));
}
