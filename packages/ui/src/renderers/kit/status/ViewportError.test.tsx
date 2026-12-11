import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ViewportError from './ViewportError.jsx';
import ViewerAlertCard, { COPIED_MS, useAlertDismissal } from './ViewerAlertCard.jsx';
import { ViewerMobileContext } from '../../../file-viewer/responsive.js';
import { viewerLinks } from '../../../file-viewer/navigation/links.js';
import { ViewerHostContext } from '../../../host/context.js';
import { testHost } from '../../../host/testing/host.js';
import { forgetFeedbackDraft } from '../../../feedback/FeedbackDialog.js';
Object.assign(globalThis, { React });
afterEach(cleanup);

it('a viewport failure is one line placed by the viewer breakpoint, never the window width', () => {
  const at = (mobile: boolean, message: string) => render(<ViewerMobileContext.Provider value={mobile}><ViewportError message={message} /></ViewerMobileContext.Provider>).container;
  expect(at(false, '').childElementCount).toBe(0);
  const desktop = at(false, 'WebGL context was lost.').querySelector('p')!;
  expect(desktop.textContent).toBe('WebGL context was lost.');
  expect(desktop.className).toMatch(/\btop-20\b/);
  expect(at(true, 'Lost.').querySelector('p')!.className).toMatch(/\btop-24\b/);
  for (const node of document.querySelectorAll('p')) expect(node.className).not.toMatch(/\bsm:/);
  const card = (mobile: boolean) => render(<ViewerMobileContext.Provider value={mobile}>
    <ViewerAlertCard alert={{ severity: 'error', title: 'Broken', message: 'No model' }} hasContent={false} onReload={() => {}} />
  </ViewerMobileContext.Provider>).container.firstElementChild!.className;
  expect(card(true)).toMatch(/\bpx-3\b/);
  expect(card(false)).toMatch(/\bpx-4\b/);
  expect(card(false)).not.toMatch(/\bsm:/);
});

/** The card as a frame shows it: its dismissal held beside it (`useAlertDismissal`). */
function FramedCard({ alert, hasContent }: { alert: object, hasContent: boolean }) {
  const { dismissed, dismiss } = useAlertDismissal(alert, { hasContent });
  return <ViewerAlertCard alert={alert} hasContent={hasContent} dismissed={dismissed} onDismiss={dismiss} onReload={() => {}} />;
}

it('says a warning beside the model over it, where it can be put away; with nothing else on screen it stays', () => {
  const warning = { severity: 'warning', title: 'Animation unavailable', message: 'Preview has no routine to play.' };
  render(<FramedCard alert={warning} hasContent />);
  expect(screen.getByRole('alert').textContent).toContain('Animation unavailable');
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
  expect(screen.queryByRole('alert')).toBeNull();
  cleanup();
  render(<FramedCard alert={warning} hasContent={false} />);
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Dismiss' })).toBeNull();
});

/** A frame whose card may start put away, with its navbar beside it: the one action it publishes. */
function NavbarFrame({ alert, startDismissed }: { alert: object | null, startDismissed: boolean }) {
  const [actions, setActions] = React.useState<readonly any[]>([]);
  const { dismissed, dismiss } = useAlertDismissal(alert, { hasContent: true, startDismissed, onNavigationActionsChange: setActions });
  return <>
    {actions.map(({ id, label, icon: Icon, onInvoke }) => <button key={id} type="button" aria-label={label} onClick={onInvoke}><Icon /></button>)}
    <ViewerAlertCard alert={alert} hasContent dismissed={dismissed} onDismiss={dismiss} onReload={() => {}} body={<p>The body</p>} />
  </>;
}

it('a card that starts put away shows its icon at once, brings the card back from it, and starts put away again once the alert changes', () => {
  const first = { severity: 'warning', blocking: false, title: '3 suggestions', message: '', key: 'a' };
  const { rerender } = render(<NavbarFrame alert={first} startDismissed />);
  expect(screen.queryByRole('alert')).toBeNull();
  const icon = screen.getByRole('button', { name: '3 suggestions' });
  expect(icon.querySelector('svg')!.getAttribute('class')).toMatch(/text-warning/);
  fireEvent.click(icon);
  expect(screen.getByRole('alert').textContent).toContain('The body');
  expect(screen.getByRole('button', { name: '3 suggestions' })).toBeTruthy();
  // The same alert again stays where the person left it; a changed one (its key alone) starts put away.
  rerender(<NavbarFrame alert={{ ...first }} startDismissed />);
  expect(screen.getByRole('alert')).toBeTruthy();
  rerender(<NavbarFrame alert={{ ...first, key: 'b' }} startDismissed />);
  expect(screen.queryByRole('alert')).toBeNull();
  // Without it, a new alert opens as it always has.
  rerender(<NavbarFrame alert={{ ...first, severity: 'error', title: '1 to fix', key: 'c' }} startDismissed={false} />);
  expect(screen.getByRole('alert').textContent).toContain('1 to fix');
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
  expect(screen.getByRole('button', { name: '1 to fix' }).querySelector('svg')!.getAttribute('class')).toMatch(/text-destructive/);
});

it('a card saying what a design has against it offers no Report Issue', () => {
  const alert = { severity: 'warning', blocking: false, title: '1 suggestion', message: '', reportable: false };
  render(<ViewerHostContext.Provider value={testHost({ links: viewerLinks({ version: '0.7.5' }) }) as any}>
    <ViewerAlertCard alert={alert} hasContent onReload={() => {}} body={<p>A row</p>} />
  </ViewerHostContext.Provider>);
  expect(screen.getByRole('alert').textContent).toContain('A row');
  expect(screen.queryByRole('link', { name: 'Report Issue' })).toBeNull();
});

/** The card and the navbar's icons as a frame and the file viewer show them: what the hook publishes, drawn as buttons. */
function NavbarCard({ alert, hasContent }: { alert: object | null, hasContent: boolean }) {
  const [actions, setActions] = React.useState<readonly any[]>([]);
  const { dismissed, dismiss } = useAlertDismissal(alert, { hasContent, scope: 'gear.step', onNavigationActionsChange: setActions });
  return <>
    <nav>{actions.map(action => <button key={action.id} type="button" onClick={action.onInvoke}>{action.label}</button>)}</nav>
    <ViewerAlertCard alert={alert} hasContent={hasContent} dismissed={dismissed} onDismiss={dismiss} onReload={() => {}} />
  </>;
}

it('the navbar\'s icon stands for as long as the alert does, the card open or put away, and toggles a card that can be put away', () => {
  const warning = { severity: 'warning', title: 'Some faces are open', message: 'The mesh has gaps.' };
  const icon = () => screen.queryByRole('navigation')!.querySelector('button');
  const shown = render(<NavbarCard alert={warning} hasContent />);
  // Open: the card, and its icon beside it.
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(icon()?.textContent).toBe('Some faces are open');
  // The icon puts it away, as the X does; the icon stays.
  fireEvent.click(icon()!);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(icon()?.textContent).toBe('Some faces are open');
  // And brings it back.
  fireEvent.click(icon()!);
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(icon()).toBeTruthy();
  // Put away by its X, the icon still brings it back.
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
  expect([screen.queryByRole('alert'), icon()?.textContent]).toEqual([null, 'Some faces are open']);
  fireEvent.click(icon()!);
  expect(screen.getByRole('alert')).toBeTruthy();
  // The alert clears: the icon goes with it.
  shown.rerender(<NavbarCard alert={null} hasContent />);
  expect([screen.queryByRole('alert'), icon()]).toEqual([null, null]);
});

it('a card the model does not survive has its icon too, and the icon leaves it open', () => {
  const error = { severity: 'error', title: 'Couldn’t load the model', message: 'No model' };
  const icon = () => screen.queryByRole('navigation')!.querySelector('button');
  render(<NavbarCard alert={error} hasContent={false} />);
  expect(icon()?.textContent).toBe('Couldn’t load the model');
  fireEvent.click(icon()!);
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(icon()?.textContent).toBe('Couldn’t load the model');
});

it('the icon goes with the view', () => {
  const actions = vi.fn();
  function Frame() { useAlertDismissal({ severity: 'warning', title: 'Gaps' }, { hasContent: true, onNavigationActionsChange: actions }); return null; }
  const shown = render(<Frame />);
  expect(actions.mock.lastCall?.[0]).toHaveLength(1);
  shown.unmount();
  expect(actions.mock.lastCall?.[0]).toEqual([]);
});

it('offers Retry, and beside it, where the host sends reports, Report bug: the feedback dialog on Bug, with what the card says', async () => {
  const alert = { severity: 'error', title: 'Couldn’t load the model', message: 'No model', reason: 'EOFError', details: 'File: /Users/ada/parts/gear.step', reload: true };
  const onReload = vi.fn();
  const card = (host?: object) => render(<ViewerHostContext.Provider value={host as any ?? null}>
    <ViewerAlertCard alert={alert} hasContent={false} onReload={onReload} file="/Users/ada/parts/gear.step" />
  </ViewerHostContext.Provider>);
  card();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(onReload).toHaveBeenCalledOnce();
  expect(screen.queryByRole('button', { name: 'Report bug' })).toBeNull();
  cleanup();
  // A host with links but no way to send a report: none.
  card(testHost({ links: viewerLinks({ version: '0.7.5' }) }));
  expect(screen.queryByRole('button', { name: 'Report bug' })).toBeNull();
  cleanup();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });  // the dialog's scroll region
  const send = vi.fn(async (_report: unknown) => ({ id: '3f2a9c1e-0000-4000-8000-000000000000' }));
  card(testHost({ links: viewerLinks({ version: '0.7.5' }), environment: { colorScheme: 'light', platform: 'linux' }, feedback: { send } }));
  const report = screen.getByRole('button', { name: 'Report bug' });
  expect([report.getAttribute('aria-haspopup'), report.getAttribute('aria-expanded')]).toEqual(['dialog', 'false']);
  await act(async () => { fireEvent.click(report); });
  const dialog = screen.getByRole('dialog', { name: 'Send feedback' });
  // On Bug, its message asked for as a bug's; What's sent: the card's words and the file's name, no path of the machine.
  expect(screen.getByRole('button', { name: 'Bug' }).getAttribute('aria-pressed')).toBe('true');
  // The card is the report: a message is theirs to add, or not.
  const field = screen.getByLabelText('Anything to add? (optional)') as HTMLTextAreaElement;
  expect([field.placeholder, field.required]).toEqual(['What were you doing when it happened?', false]);
  const sent = (name: string) => dialog.querySelector(`[data-feedback-sent="${name}"]`)?.textContent;
  expect(['error-title', 'error-message', 'error-reason', 'error-file', 'error-details'].map(sent))
    .toEqual(['Couldn’t load the model', 'No model', 'EOFError', 'gear.step', 'File: gear.step']);
  expect(dialog.textContent).not.toContain('/Users/ada');
  fireEvent.change(field, { target: { value: 'It would not open.' } });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send' })); });
  expect(send).toHaveBeenCalledWith({ kind: 'bug', message: 'It would not open.', include_context: true, language: 'en',
    alert: { title: 'Couldn’t load the model', message: 'No model', reason: 'EOFError', details: 'File: gear.step', file: 'gear.step' } });
  expect(screen.getByText('Thanks! Your reference is 3F2A9C1E.')).toBeTruthy();
  cleanup();
  forgetFeedbackDraft();
  // An error that is the model's to correct is no bug of the project's: no Report bug, Retry stays.
  render(<ViewerHostContext.Provider value={testHost({ links: viewerLinks({ version: '0.7.5' }), feedback: { send } }) as any}>
    <ViewerAlertCard alert={{ ...alert, reportable: false }} hasContent={false} onReload={onReload} file="/Users/ada/parts/gear.step" />
  </ViewerHostContext.Provider>);
  expect(screen.queryByRole('button', { name: 'Report bug' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
  vi.unstubAllGlobals();
});

it('copies the whole of Details, however far they scroll, from the icon in their corner, through the host\'s clipboard', async () => {
  vi.useFakeTimers();
  try {
    const traceback = Array.from({ length: 60 }, (_, line) => `  File "/Users/ada/parts/gear.py", line ${line + 1}, in build`);
    const details = ['File: /Users/ada/parts/gear.step', 'Operation: loading geometry', 'Traceback (most recent call last):', ...traceback,
      'ValueError: the gear has no teeth'].join('\n');
    const alert = { severity: 'error', title: 'Couldn’t prepare the model', message: 'The viewer couldn’t finish processing this model.',
      recovery: 'Try again. If this continues, check the viewer’s terminal output.', details, reload: true };
    const writeText = vi.fn(async (_text: string | Promise<string>) => {});
    const host = testHost({ clipboard: { writeText, readText: async () => '', writeImage: async () => {} } });
    render(<ViewerHostContext.Provider value={host}>
      <ViewerAlertCard alert={alert} hasContent={false} onReload={() => {}} file="/Users/ada/parts/gear.step" />
    </ViewerHostContext.Provider>);
    // Inside Details, at the top-right corner of their box.
    const disclosure = screen.getByText('Details').closest('details')!;
    expect(disclosure.open).toBe(false);
    fireEvent.click(screen.getByText('Details'));
    expect(disclosure.open).toBe(true);
    const copy = screen.getByRole('button', { name: 'Copy error details' });
    expect(disclosure.contains(copy)).toBe(true);
    expect(copy.closest('[data-alert-details]')?.querySelector('pre')?.textContent).toBe(details);

    await act(async () => { fireEvent.click(copy); });
    expect(writeText.mock.calls).toEqual([[details]]);
    // A tick for a moment, then the icon again.
    expect(screen.getByRole('button', { name: 'Error details copied' })).toBe(copy);
    act(() => { vi.advanceTimersByTime(COPIED_MS); });
    expect(screen.getByRole('button', { name: 'Copy error details' })).toBe(copy);
    expect(screen.queryByRole('status')).toBeNull();

    // A clipboard that refuses it is said, never silent; the icon stays, to try again.
    writeText.mockRejectedValueOnce(new DOMException('Write permission denied.', 'NotAllowedError'));
    await act(async () => { fireEvent.click(copy); });
    expect(screen.getByRole('status').textContent).toBe('The details could not be copied. Select them above and copy them.');
    expect(screen.getByRole('button', { name: 'Copy error details' })).toBe(copy);
    await act(async () => { fireEvent.click(copy); });
    expect(writeText).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole('status')).toBeNull();
  } finally { vi.useRealTimers(); }
});

it('offers no copy where there is no clipboard to copy to', () => {
  render(<ViewerAlertCard alert={{ severity: 'error', title: 'Broken', message: 'No model', details: 'File: gear.step' }} hasContent={false} onReload={() => {}} />);
  fireEvent.click(screen.getByText('Details'));
  expect(screen.getByText('File: gear.step')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Copy error details' })).toBeNull();
});
