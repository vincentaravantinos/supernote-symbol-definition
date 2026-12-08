// B-078: the host lifts its pen block when it detects our content, so each
// interactive pop-up re-asserts it (showPluginView) once on screen — now
// and +300 ms — but never after that pop-up has gone (a late re-send would
// reopen an empty view).
import {world} from '../fakes/snPluginLib';
import {reassertPenBlock, openPicker, selectSymbol, showMessage, dismissMessage, setIdle} from '../../src/logic/pickerBridge';

const shows = () => world.calls.filter(c => c === 'showPluginView').length;

beforeEach(() => { jest.useFakeTimers(); world.reset(); setIdle(); });
afterEach(() => { jest.useRealTimers(); setIdle(); });

test('re-sends now and again after 300 ms while the pop-up is open', async () => {
  openPicker([]);
  reassertPenBlock('picker');
  expect(shows()).toBe(1);
  jest.advanceTimersByTime(300);
  expect(shows()).toBe(2);
  selectSymbol(null);
});

test('skips the late re-send once the pop-up was dismissed', () => {
  openPicker([]);
  reassertPenBlock('picker');
  selectSymbol(null);
  jest.advanceTimersByTime(300);
  expect(shows()).toBe(1);
});

test('skips the late re-send once another pop-up replaced it', () => {
  openPicker([]);
  reassertPenBlock('picker');
  selectSymbol(null);
  showMessage('next');
  jest.advanceTimersByTime(300);
  expect(shows()).toBe(1);
  dismissMessage();
});

test('does nothing for a pop-up that is not showing', () => {
  reassertPenBlock('picker');
  jest.advanceTimersByTime(300);
  expect(shows()).toBe(0);
});
