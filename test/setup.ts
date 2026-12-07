// In-memory stand-in for the plugin's native storage module
// (src/utils/fileStorage.ts reads NativeModules.SDFileStorage at load).
import {NativeModules} from 'react-native';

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
