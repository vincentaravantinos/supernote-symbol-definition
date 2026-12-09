// In-memory stand-in for the plugin's native storage module
// (src/utils/fileStorage.ts reads NativeModules.SDFileStorage at load).
import {NativeModules, Image} from 'react-native';
import {world} from './fakes/snPluginLib';

let stored: string | null = null;
NativeModules.SDFileStorage = {
  readFile: async () => stored,
  writeFile: async (json: string) => { stored = json; return true; },
  cleanupOldVersions: async () => ({freed: 0, kept: ''}),
};
(global as any).__resetStorage = () => { stored = null; };

// The plugin logs every step for logcat; keep test output readable.
// Warnings and errors stay visible.
jest.spyOn(console, 'log').mockImplementation(() => {});

// An image loads only if its file is on the (fake) tablet's disk.
(Image as any).getSize = (uri: string, ok: (w: number, h: number) => void, err: (e: any) => void) => {
  const path = uri.replace(/^file:\/\//, '').replace(/\?.*$/, '');
  if (world.files.has(path)) ok(100, 50); else err(new Error('no such file'));
};
