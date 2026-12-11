// Studio (studio-base): an alert card's Report Issue, where the host opens issues in its own tracker.
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ViewerAlertCard from './ViewerAlertCard.jsx';
import { viewerLinks } from '../../../file-viewer/navigation/links.js';
import { ViewerHostContext } from '../../../host/context.js';
import { testHost } from '../../../host/testing/host.js';

afterEach(cleanup);

it("hands Report Issue the card's words, with no path of the machine, where the host has no feedback dialog", () => {
  const alert = { severity: 'error', title: 'Couldn’t load the model', message: 'No model', reason: 'EOFError', details: 'File: /Users/ada/parts/gear.step', reload: true };
  const reportIssue = vi.fn();
  const card = (host: object, shown: object = alert) => render(<ViewerHostContext.Provider value={host as any}>
    <ViewerAlertCard alert={shown} hasContent={false} onReload={() => {}} file="/Users/ada/parts/gear.step" />
  </ViewerHostContext.Provider>);
  card(testHost({ links: viewerLinks({ version: '0.11.25' }), reportIssue }));
  expect(screen.queryByRole('button', { name: 'Report bug' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Report Issue' }));
  expect(reportIssue).toHaveBeenCalledWith({ title: 'Couldn’t load the model', message: 'No model', reason: 'EOFError', details: 'File: gear.step', file: 'gear.step' });
  cleanup();
  // Where the host sends reports itself, its Report bug stands alone.
  card(testHost({ links: viewerLinks({ version: '0.11.25' }), reportIssue, feedback: { send: vi.fn() } }));
  expect(screen.queryByRole('button', { name: 'Report Issue' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Report bug' })).toBeTruthy();
  cleanup();
  // An error that is the model's to correct is no issue of Studio's.
  card(testHost({ links: viewerLinks({ version: '0.11.25' }), reportIssue }), { ...alert, reportable: false });
  expect(screen.queryByRole('button', { name: 'Report Issue' })).toBeNull();
});
