import {NativeModules} from 'react-native';

type SDFileStorageModule = {
  readFile(): Promise<string | null>;
  writeFile(json: string): Promise<boolean>;
};

const _mod = NativeModules.SDFileStorage as SDFileStorageModule | undefined;

export async function readStorageJson(): Promise<string | null> {
  return _mod ? _mod.readFile() : null;
}

export async function writeStorageJson(json: string): Promise<void> {
  if (_mod) await _mod.writeFile(json);
}
