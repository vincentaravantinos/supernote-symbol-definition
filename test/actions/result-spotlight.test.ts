// CR-059 / REQ-280: picking an entry in a result list (usages or orphans)
// opens its page and spotlights that very reference.
import {freshWorld, defineTerm, insertReference, eraseTerm, termElements} from '../helpers/scenario';
import {handleTermOperationsButton, handleInspectOrphansButton} from '../../src/index';
import {getPickerState, chooseResult, dismissHighlight, dismissMessage} from '../../src/logic/pickerBridge';
import {parseTag} from '../../src/utils/tags';
import {world} from '../fakes/snPluginLib';

async function until(pred: () => boolean, ms = 4000) {
  const end = Date.now() + ms;
  while (!pred() && Date.now() < end) await new Promise(r => setTimeout(r, 5));
}

let id: string;
beforeEach(async () => {
  freshWorld();
  id = await defineTerm(0);
  await insertReference(1, id);
  await insertReference(2, id);
  world.currentPage = 0;
});

async function pickEntryAndExpectSpotlight(open: () => Promise<void>) {
  const done = open();
  await until(() => getPickerState().mode === 'results');
  const entry = getPickerState().results!.groups[0].entries.find(e => e.page === 2)!;
  chooseResult({jump: entry.page, rect: entry.rect});
  await until(() => getPickerState().mode === 'highlight');
  expect(world.currentPage).toBe(2);
  // In overlay units (dp), with the term spotlight's margin — not raw px.
  const {PixelRatio} = require('react-native');
  const dp = PixelRatio.get(), r = entry.rect, pad = 47;
  expect(getPickerState().highlightRects).toEqual([{left: (r.left - pad) / dp, top: (r.top - pad) / dp,
    width: (r.right - r.left + 2 * pad) / dp, height: (r.bottom - r.top + 2 * pad) / dp}]);
  dismissHighlight();
  await done;
}

test('Find usages: the picked usage is spotlighted on its page', async () => {
  world.lasso = termElements(0, id).filter((e: any) => parseTag(e.userData).kind === 'defmark');
  await pickEntryAndExpectSpotlight(() => handleTermOperationsButton());
});

test('Find orphans: the picked orphan is spotlighted on its page', async () => {
  eraseTerm(0, id);
  await pickEntryAndExpectSpotlight(async () => {
    await handleInspectOrphansButton();
  });
});

// On the tablet a programmatic jump takes longer than the 5 quick checks
// a link tap gets (s1r27: gave up after 40 ms, page arrived later).
test('the spotlight still comes when the jump takes a while to land', async () => {
  world.jumpLatencyReads = 8;
  world.lasso = termElements(0, id).filter((e: any) => parseTag(e.userData).kind === 'defmark');
  await pickEntryAndExpectSpotlight(() => handleTermOperationsButton());
});
