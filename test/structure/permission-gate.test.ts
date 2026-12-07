// Verification argument "permission gate" (REQ-170, REQ-180): every entry
// point asks for permission before touching the note, and cancels silently
// when it isn't granted. Manual TC-039/040 cover the dialog itself on one
// path; this covers every path. If a new entry point is wired in index.js
// without being listed here, the last test fails.
import * as fs from 'fs';
import * as path from 'path';
import {world} from '../fakes/snPluginLib';
import {freshWorld} from '../helpers/scenario';
import {getPickerState} from '../../src/logic/pickerBridge';
import {
  handleLassoButton, handleSidebarButton, handleInspectOrphansButton, handleRepairButton, onMotionUp, onMotionDown,
} from '../../src/index';
import {BTN_DEFINE_ID, BTN_USAGES_ID, BTN_ASSIGN_ID} from '../../src/constants';

const NOTE_ACCESS = /^(getElements|insertElements|deleteElements|modifyElements|getLassoElements|getNoteTotalPageNum|generateNotePng|lassoElements)/;

const ENTRY_POINTS: Record<string, () => Promise<void>> = {
  '(Re)Define Term': () => handleLassoButton(BTN_DEFINE_ID),
  'Find Usages': () => handleLassoButton(BTN_USAGES_ID),
  'Assign Definition': () => handleLassoButton(BTN_ASSIGN_ID),
  'Insert Reference': () => handleSidebarButton(),
  'Find Orphans': () => handleInspectOrphansButton(),
  'Repair Terms': () => handleRepairButton(),
  'finger tap': async () => { await onMotionDown(); await onMotionUp(500, 500); },
};

function withTimeout(p: Promise<void>, ms = 2000): Promise<'done' | 'hung'> {
  return Promise.race([p.then(() => 'done' as const), new Promise<'hung'>(r => setTimeout(() => r('hung'), ms))]);
}

beforeEach(() => {
  freshWorld();
  world.permissions.clear();   // nothing granted…
  world.requestAnswer = 0;     // …and the user doesn't grant it
  world.calls = [];
});

test.each(Object.keys(ENTRY_POINTS))('%s: not granted → no note access, no message', async name => {
  const outcome = await withTimeout(ENTRY_POINTS[name]());
  expect(outcome).toBe('done');                                     // a message would block → 'hung'
  expect(getPickerState().mode).toBe('idle');
  expect(world.calls.filter(c => NOTE_ACCESS.test(c))).toEqual([]);
  expect(world.calls.some(c => c.startsWith('hasPermission'))).toBe(true);
});

test('buttons ask for the missing permission (REQ-170)', async () => {
  for (const name of Object.keys(ENTRY_POINTS).filter(n => n !== 'finger tap')) {
    world.calls = [];
    await withTimeout(ENTRY_POINTS[name]());
    expect({name, asked: world.calls.some(c => c.startsWith('requestPermission'))}).toEqual({name, asked: true});
  }
});

test('every entry point wired in index.js is covered above', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../index.js'), 'utf8');
  const imported = (src.match(/import \{([^}]*)\} from '\.\/src\/index'/) ?? [])[1] ?? '';
  const wired = imported.split(',').map(s => s.trim()).filter(Boolean).sort();
  expect(wired).toEqual(['handleInspectOrphansButton', 'handleLassoButton', 'handleRepairButton', 'handleSidebarButton', 'onMotionDown', 'onMotionUp']);
});
