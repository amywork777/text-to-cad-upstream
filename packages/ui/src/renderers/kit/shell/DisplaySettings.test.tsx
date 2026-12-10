import { expect, it, vi } from 'vitest';
import { displaySections, studioDisplayGroups } from '../../../../dist/renderers/kit/shell/DisplaySettings.js';

// Studio (studio-base): Jake's display column holds Style and Projection; Studio's Display card holds the renderer's
// own switches, and, where there is no navbar to open Settings (Studio's views), the person's Background, Navigation
// and Show grid.
const person = {
  background: { value: 'light', onChange() {} }, navigation: { value: 'cube', onChange() {} }, grid: { value: true, onChange() {} },
};
const gates = [{ id: 'loads', label: 'Loads', checked: true, onChange: vi.fn() }];

it('Studio\'s Display card: the renderer\'s switches, then the person\'s settings only where there is no navbar', () => {
  const ids = (groups: { id: string }[]) => groups.map(group => group.id);
  expect(ids(studioDisplayGroups({ navbar: false, ...person, gates }))).toEqual(['gate-loads', 'background', 'navigation', 'grid']);
  expect(ids(studioDisplayGroups({ navbar: true, ...person, gates }))).toEqual(['gate-loads']);
  expect(studioDisplayGroups({ navbar: true, ...person })).toEqual([]);
  // The switches are the file's own section, the person's the second.
  const sections = displaySections(studioDisplayGroups({ navbar: false, ...person, gates }));
  expect(sections.map((section: { id: string }[]) => section.map(row => row.id))).toEqual([['gate-loads'], ['background', 'navigation', 'grid']]);
  // Navigation keeps Studio's view cube first.
  const navigation = studioDisplayGroups({ navbar: false, navigation: person.navigation }).find((group: { id: string }) => group.id === 'navigation');
  expect(navigation.options.map((option: { value: string }) => option.value)).toEqual(['cube', 'axes']);
});
