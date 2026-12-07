import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {ResultsView} from '../../App';

function texts(list: any): string[] {
  let tree: any;
  act(() => { tree = renderer.create(<ResultsView list={list} cacheBust={0} failed={new Set()} onPreviewError={() => {}} />); });
  return tree.root.findAll((n: any) => typeof n.props.children === 'string').map((n: any) => n.props.children);
}

const now = Date.now();

test('empty orphan list says so (REQ-270)', () => {
  expect(texts({kind: 'orphans', groups: [], gatheredAt: now})).toContain('No orphaned references.');
});

test('empty usages list says so (REQ-076)', () => {
  expect(texts({kind: 'usages', groups: [{symbolId: 's', entries: []}], gatheredAt: now})).toContain('No usages found for this term.');
});

test('the list shows its age and offers Refresh (REQ-250, REQ-260)', () => {
  const t = texts({kind: 'orphans', groups: [], gatheredAt: now - 5 * 60_000});
  expect(t).toContain('Updated 5 min ago');
  expect(t).toContain('Refresh');
});

test('each entry is labelled with its page (REQ-064)', () => {
  const entry = {page: 6, rect: {left: 600, top: 400, right: 700, bottom: 460}, pngPath: '/p.png'};
  expect(texts({kind: 'usages', groups: [{symbolId: 's', entries: [entry]}], gatheredAt: now})).toContain('p. 7');
});
