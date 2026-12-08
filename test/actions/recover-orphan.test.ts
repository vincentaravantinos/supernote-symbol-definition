// B-079 / REQ-099: recovering an orphaned term (lasso one of its
// references, press (Re)Define) keeps every reference linked — to the new
// definition. A stroke belongs to one link only (fake: code 513), so the
// old link must go before the new one is inserted.
import {freshWorld, defineTerm, insertReference, eraseTerm, referenceStrokes, termLinks} from '../helpers/scenario';
import {recoverOrphanAction} from '../../src/logic/recoverOrphanAction';
import {world} from '../fakes/snPluginLib';

let id: string;
beforeEach(async () => {
  freshWorld();
  id = await defineTerm(0);
  await insertReference(1, id);
  await insertReference(2, id);
  eraseTerm(0, id);
});

function expectOneLinkPerReferenceTo(destPage: number) {
  for (const p of [1, 2]) {
    const links = termLinks(p, id);
    expect({page: p, links: links.length}).toEqual({page: p, links: 1});
    expect({page: p, dest: links[0].destPage}).toEqual({page: p, dest: destPage});
  }
}

test('every reference keeps exactly one link, to the new definition', async () => {
  world.currentPage = 1;
  expect(await recoverOrphanAction(world.currentFile, 1, id, referenceStrokes(1, id))).toBeNull();
  expectOneLinkPerReferenceTo(1);
});

test('…even when the tablet reports a delete that did not land', async () => {
  world.currentPage = 1;
  world.dropNextDeletes = 1;
  expect(await recoverOrphanAction(world.currentFile, 1, id, referenceStrokes(1, id))).toBeNull();
  expectOneLinkPerReferenceTo(1);
});
