import {freshWorld, defineTerm, insertReference, eraseTerm, copyPasteTerm, writeInk, referenceStrokes} from '../helpers/scenario';
import {gatherUsages, gatherOrphans, cachedUsages, cachedOrphans} from '../../src/logic/resultLists';
import {renameAction} from '../../src/logic/renameAction';
import {recoverOrphanAction} from '../../src/logic/recoverOrphanAction';
import {duplicateCopiesRefusal} from '../../src/logic/refusals';
import {parseTag} from '../../src/utils/tags';
import {world} from '../fakes/snPluginLib';

const file = () => world.currentFile;
beforeEach(() => freshWorld());

describe('Find Usages', () => {
  test('refuses a term with two physical copies (REQ-078)', async () => {
    const id = await defineTerm(0);
    copyPasteTerm(0, 2, id);
    expect(await gatherUsages(file(), id)).toBe(duplicateCopiesRefusal([0, 2], 'finding its usages'));
  });

  test('a term with no references gives an empty list (REQ-076)', async () => {
    const id = await defineTerm(0);
    const list: any = await gatherUsages(file(), id);
    expect(list.groups[0].entries).toEqual([]);
  });

  test('inserting a reference drops the saved list, so the next one includes it (REQ-320)', async () => {
    const id = await defineTerm(0);
    await insertReference(1, id);
    await gatherUsages(file(), id);
    expect(cachedUsages(file(), id)).toBeDefined();
    await insertReference(2, id);
    expect(cachedUsages(file(), id)).toBeUndefined();
    const list: any = await gatherUsages(file(), id);
    expect(list.groups[0].entries.map((e: any) => e.page)).toEqual([1, 2]);
  });

  test('redefining the term drops its saved list (REQ-330)', async () => {
    const id = await defineTerm(0);
    await insertReference(1, id);
    await gatherUsages(file(), id);
    const newInk = writeInk(0, 6000, 3000);
    const msg = await renameAction(file(), 0, id, [newInk]);
    expect(msg).toBeNull();
    expect(cachedUsages(file(), id)).toBeUndefined();
  });
});

describe('Find Orphans', () => {
  test('groups orphaned references by term and marks each one (REQ-060, REQ-061, REQ-063)', async () => {
    const a = await defineTerm(0, 3000, 3000);
    const b = await defineTerm(0, 3000, 8000);
    await insertReference(1, a);
    await insertReference(2, a);
    await insertReference(2, b);
    eraseTerm(0, a);
    const list: any = await gatherOrphans(file());
    expect(list.groups.map((g: any) => g.symbolId)).toEqual([a]);
    expect(list.groups[0].entries.map((e: any) => e.page)).toEqual([1, 2]);
    const warns = (p: number) => world.note().pages[p].filter((e: any) => parseTag(e.userData).kind === 'warn').length;
    expect([warns(1), warns(2)]).toEqual([1, 1]);
  });

  test('no orphans gives an empty list (REQ-270)', async () => {
    const a = await defineTerm(0);
    await insertReference(1, a);
    const list: any = await gatherOrphans(file());
    expect(list.groups).toEqual([]);
  });

  test('recovering an orphaned term removes it from the saved list (REQ-310)', async () => {
    const a = await defineTerm(0);
    await insertReference(1, a);
    eraseTerm(0, a);
    await gatherOrphans(file());
    expect(cachedOrphans(file())!.groups).toHaveLength(1);
    world.currentPage = 1;
    const msg = await recoverOrphanAction(file(), 1, a, referenceStrokes(1, a));
    expect(msg).toBeNull();
    expect(cachedOrphans(file())!.groups).toHaveLength(0);
  });
});
