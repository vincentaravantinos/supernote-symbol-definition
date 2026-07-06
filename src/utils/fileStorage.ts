import {NativeModules} from 'react-native';

type SDFileStorageModule = {
  readFile(): Promise<string | null>;
  writeFile(json: string): Promise<boolean>;
  cleanupOldVersions(pluginDir: string): Promise<{freed: number; kept: string}>;
};

const _mod = NativeModules.SDFileStorage as SDFileStorageModule | undefined;

export async function readStorageJson(): Promise<string | null> {
  return _mod ? _mod.readFile() : null;
}

export async function writeStorageJson(json: string): Promise<void> {
  if (_mod) await _mod.writeFile(json);
}

export function cleanupPluginDir(pluginDir: string): void {
  if (!_mod) return;
  _mod.cleanupOldVersions(pluginDir)
    .then(r => {
      if (r.freed > 0)
        console.log(`[SDCleanup] freed ${(r.freed / 1_048_576).toFixed(1)} MB, kept ${r.kept}`);
    })
    .catch(e => console.warn('[SDCleanup] cleanup error:', e));
}
