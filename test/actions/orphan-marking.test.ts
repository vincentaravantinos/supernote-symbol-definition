// REQ-050/051/052, REQ-061: one ⚠ per orphaned reference, whichever path
// marks it. Reference for placement: Find orphans' own marker (the path
// TC-020/TC-009 checked on-device), not a formula.
import {freshWorld, defineTerm, insertReference, eraseTerm, copyPasteReference} from '../helpers/scenario';
import {markOrphanInstance} from '../../src/logic/orphanWarning';
import {gatherOrphans} from '../../src/logic/resultLists';
import {invalidateAllLoadedPages} from '../../src/logic/refRectCache';
import {parseTag} from '../../src/utils/tags';
import {world} from '../fakes/snPluginLib';

const file = () => world.currentFile;
beforeEach(() => { freshWorld(); invalidateAllLoadedPages(); });

const warns = (p: number) => world.note().pages[p].filter((e: any) => parseTag(e.userData).kind === 'warn');
const links = (p: number, id: string) => world.note().pages[p]
  .filter((e: any) => { const t = parseTag(e.userData); return t.kind === 'reflink' && t.id === id; })
  .map((e: any) => ({num: e.numInPage as number, refId: (parseTag(e.userData) as any).refId as string}));
const rect = (w: any) => w.textBox.textRect;

async function orphanedReference(): Promise<{id: string; refId: string; linkNum: number}> {
  const id = await defineTerm(0);
  await insertReference(1, id);
  eraseTerm(0, id);
  const [l] = links(1, id);
  return {id, refId: l.refId, linkNum: l.num};
}

test('marking via the "term gone" tap, then via the known-orphan tap, leaves one ⚠ (REQ-052)', async () => {
  const {id, refId, linkNum} = await orphanedReference();
  await markOrphanInstance(file(), 1, id, refId);
  await markOrphanInstance(file(), 1, id, refId, linkNum);
  expect(warns(1)).toHaveLength(1);
});

test('both tap paths place the ⚠ where Find orphans does', async () => {
  const {id, refId, linkNum} = await orphanedReference();
  await gatherOrphans(file());
  const reference = rect(warns(1)[0]);
  for (const num of [undefined, linkNum]) {
    world.note().pages[1] = world.note().pages[1].filter((e: any) => parseTag(e.userData).kind !== 'warn');
    await markOrphanInstance(file(), 1, id, refId, num);
    expect(rect(warns(1)[0])).toEqual(reference);
  }
});

test('copies pasted on the same page each get their own ⚠, once (REQ-061, REQ-052)', async () => {
  const id = await defineTerm(0);
  await insertReference(1, id);
  copyPasteReference(1, 1, id);
  eraseTerm(0, id);
  await gatherOrphans(file());
  expect(warns(1)).toHaveLength(2);
  expect(new Set(links(1, id).map(l => l.refId)).size).toBe(2);
  await gatherOrphans(file());
  expect(warns(1)).toHaveLength(2);
});

test('a pasted copy sharing the ID gets its own ⚠; the marked original does not get a second (REQ-051, REQ-052)', async () => {
  const {id, refId, linkNum} = await orphanedReference();
  await markOrphanInstance(file(), 1, id, refId, linkNum);
  copyPasteReference(1, 1, id);
  const copyNum = links(1, id).find(l => l.num !== linkNum)!.num;
  await markOrphanInstance(file(), 1, id, refId, linkNum);
  expect(warns(1)).toHaveLength(1);
  const copyRefId = links(1, id).find(l => l.num === copyNum)!.refId;
  expect(copyRefId).not.toBe(refId);
  await markOrphanInstance(file(), 1, id, copyRefId, copyNum);
  expect(warns(1)).toHaveLength(2);
});
