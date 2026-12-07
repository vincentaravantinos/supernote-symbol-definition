import {freshWorld, defineTerm, insertReference} from '../helpers/scenario';
import {gatherUsages} from '../../src/logic/resultLists';
import {world} from '../fakes/snPluginLib';

beforeEach(() => freshWorld());

test('Find Usages lists every reference to the term, by page (REQ-070, REQ-064)', async () => {
  const id = await defineTerm(0);
  await insertReference(1, id);
  await insertReference(3, id);
  const list = await gatherUsages(world.currentFile, id);
  expect(typeof list).not.toBe('string');
  const entries = (list as any).groups[0].entries;
  expect(entries.map((e: any) => e.page)).toEqual([1, 3]);
});
