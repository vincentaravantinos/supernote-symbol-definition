/**
 * Plugin view — busy overlay and symbol picker.
 * @format
 */

import React, {useState, useEffect} from 'react';
import {Dimensions, Image, PixelRatio, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {getPickerState, setPickerListener, selectSymbol, chooseAction, reassertPenBlock, dismissMessage, resolveConfirm, dismissHighlight, chooseResult, chooseOperation, HighlightRect} from './src/logic/pickerBridge';
import type {ResultEntry, ResultList} from './src/logic/resultLists';
import {RESULT_STRIP_PAGE_WIDTH, RESULT_STRIP_ABOVE, RESULT_STRIP_BELOW, RESULT_STRIP_SCALE} from './src/constants';

// CR-020/CR-025: "spotlight" — dim everything except 1 or 2 clear windows,
// via a grid-partition (distinct x/y boundaries from every rect, dim every
// resulting cell whose center falls inside none of them) rather than a
// single translucent backdrop with a cutout, which RN/View has no
// primitive for. Subsumes CR-020's original hand-coded 4-band single-rect
// case rather than special-casing it — same code path for 1 or 2 rects.
function computeSpotlightBands(rects: HighlightRect[], winW: number, winH: number): HighlightRect[] {
  const xs = Array.from(new Set([0, winW, ...rects.map(r => r.left), ...rects.map(r => r.left + r.width)])).sort((a, b) => a - b);
  const ys = Array.from(new Set([0, winH, ...rects.map(r => r.top), ...rects.map(r => r.top + r.height)])).sort((a, b) => a - b);
  const bands: HighlightRect[] = [];
  for (let i = 0; i < ys.length - 1; i++) {
    for (let j = 0; j < xs.length - 1; j++) {
      const left = xs[j], right = xs[j + 1];
      const top = ys[i], bottom = ys[i + 1];
      const cx = (left + right) / 2, cy = (top + bottom) / 2;
      const insideAny = rects.some(r => cx >= r.left && cx <= r.left + r.width && cy >= r.top && cy <= r.top + r.height);
      if (!insideAny) bands.push({left, top, width: right - left, height: bottom - top});
    }
  }
  return bands;
}

// CR-001: page renderings are in page px (= screen px); RN layout is in
// points, so every crop value is divided by the pixel ratio.
const PAGE_W = 1404, PAGE_H = 1872;
const STRIP_K = RESULT_STRIP_SCALE / PixelRatio.get();
const STRIP_W = RESULT_STRIP_PAGE_WIDTH * STRIP_K;
const PAGE_COL_W = 52; // "p. N" column left of each strip

// REQ-300: the reference plus what's written left and right of it — a
// fixed-width window of the page rendering, centred on the reference.
function ResultStrip({entry, cacheBust}: {entry: ResultEntry; cacheBust: number}): React.JSX.Element {
  const r = entry.rect;
  const left = Math.min(PAGE_W - RESULT_STRIP_PAGE_WIDTH, Math.max(0, (r.left + r.right) / 2 - RESULT_STRIP_PAGE_WIDTH / 2));
  const top = Math.max(0, r.top - RESULT_STRIP_ABOVE);
  const height = Math.min(PAGE_H, r.bottom + RESULT_STRIP_BELOW) - top;
  return (
    <View style={{width: STRIP_W, height: height * STRIP_K, overflow: 'hidden'}}>
      <Image
        source={{uri: 'file://' + entry.pngPath + '?t=' + cacheBust}}
        style={{position: 'absolute', left: -left * STRIP_K, top: -top * STRIP_K, width: PAGE_W * STRIP_K, height: PAGE_H * STRIP_K}}
        resizeMode="stretch"
      />
    </View>
  );
}

// REQ-250
export function ago(since: number): string {
  const min = Math.floor((Date.now() - since) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.floor(h / 24)} day(s) ago`;
}

export function ResultsView({list, cacheBust, failed, onPreviewError}: {
  list: ResultList;
  cacheBust: number;
  failed: Set<string>;
  onPreviewError: (symbolId: string) => void;
}): React.JSX.Element {
  const orphans = list.kind === 'orphans';
  const entryCount = list.groups.reduce((n, g) => n + g.entries.length, 0);
  return (
    <View key="results" style={styles.backdrop} onLayout={() => reassertPenBlock('results')}>
      <View style={[styles.card, styles.resultsCard]}>
        <Text style={styles.title}>{orphans ? 'Orphaned references' : 'Usages'}</Text>
        <View style={styles.resultsBar}>
          <Text style={styles.resultsAge}>{'Updated ' + ago(list.gatheredAt)}</Text>
          <TouchableOpacity style={styles.smallBtn} onPress={() => chooseResult('refresh')}>
            <Text style={styles.cancelText}>Refresh</Text>
          </TouchableOpacity>
        </View>
        {entryCount === 0 ? (
          <Text style={styles.messageText}>
            {orphans ? 'No orphaned references.' : 'No usages found for this term.'}
          </Text>
        ) : (
          <ScrollView style={styles.resultsList}>
            {list.groups.map(g => (
              <View key={g.symbolId} style={styles.resultsGroup}>
                <View style={styles.resultsHeader}>
                  {g.previewPath && !failed.has(g.symbolId) ? (
                    <Image
                      source={{uri: 'file://' + g.previewPath + '?t=' + cacheBust}}
                      style={styles.preview}
                      resizeMode="contain"
                      onError={() => onPreviewError(g.symbolId)}
                    />
                  ) : (
                    <Text style={styles.rowText}>{orphans ? 'Deleted term' : 'Term'}</Text>
                  )}
                  <Text style={styles.resultsPage}>
                    {g.entries.length + (g.entries.length === 1 ? ' reference' : ' references')}
                  </Text>
                </View>
                {g.entries.map((e, i) => (
                  <TouchableOpacity key={i} style={[styles.resultsRow, i > 0 && styles.resultsRowSep]} onPress={() => chooseResult({jump: e.page, rect: e.rect})}>
                    <Text style={styles.resultsPageCol}>{'p. ' + (e.page + 1)}</Text>
                    <ResultStrip entry={e} cacheBust={cacheBust} />
                  </TouchableOpacity>
                ))}
              </View>
            ))}
          </ScrollView>
        )}
        <TouchableOpacity style={styles.cancelBtn} onPress={() => chooseResult(null)}>
          <Text style={styles.cancelText}>Close</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// B-078: every pop-up you tap gets its own root `key` (so it's a fresh view
// and onLayout fires — React would otherwise reuse the busy view's root) and
// re-asserts the host's pen block once laid out (pickerBridge.ts).
export default function App(): React.JSX.Element | null {
  const [, forceUpdate] = useState(0);
  // Orphan-group previews whose file turned out missing — text instead.
  const [failedPreviews, setFailedPreviews] = useState<Set<string>>(new Set());

  useEffect(() => {
    setPickerListener(() => forceUpdate(n => n + 1));
    return () => setPickerListener(null);
  }, []);

  const {mode, symbols, cacheBust, message, highlightRects, confirmLabel, results, choices} = getPickerState();

  if (mode === 'idle') return null;

  if (mode === 'results' && results) {
    return (
      <ResultsView
        list={results}
        cacheBust={cacheBust}
        failed={failedPreviews}
        onPreviewError={id => setFailedPreviews(prev => new Set(prev).add(id))}
      />
    );
  }

  if (mode === 'highlight') {
    const {width: winW, height: winH} = Dimensions.get('window');
    const bands = computeSpotlightBands(highlightRects, winW, winH);
    return (
      <TouchableOpacity
        key="highlight"
        onLayout={() => reassertPenBlock('highlight')}
        style={styles.highlightBackdrop}
        activeOpacity={1}
        onPress={() => dismissHighlight()}>
        {bands.map((b, i) => (
          <View key={i} style={[styles.spotlightDim, b]} />
        ))}
      </TouchableOpacity>
    );
  }

  if (mode === 'busy') {
    // CR-017: message doubles as page-by-page scan progress text when
    // set (updateBusyText); falls back to the static default otherwise.
    return (
      <View style={styles.backdrop}>
        <View style={styles.busyCard}>
          <Text style={styles.title}>Term Definition</Text>
          <Text style={styles.sub}>{message || 'Working…'}</Text>
        </View>
      </View>
    );
  }

  if (mode === 'notice') {
    // CR-021: purely informational, no button — self-dismisses on its
    // own (index.ts's showBusyNotice), unlike 'message' mode.
    return (
      <View style={styles.backdrop}>
        <View style={styles.busyCard}>
          <Text style={styles.title}>Term Definition</Text>
          <Text style={styles.sub}>{message}</Text>
        </View>
      </View>
    );
  }

  if (mode === 'message') {
    return (
      <View key="message" style={styles.backdrop} onLayout={() => reassertPenBlock('message')}>
        <View style={styles.card}>
          <Text style={styles.title}>Term Definition</Text>
          <Text style={styles.messageText}>{message}</Text>
          <TouchableOpacity style={styles.cancelBtn} onPress={() => dismissMessage()}>
            <Text style={styles.cancelText}>OK</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // CR-054: the Term Operations choice (REQ-370–390).
  if (mode === 'choice') {
    return (
      <View key="choice" style={styles.backdrop} onLayout={() => reassertPenBlock('choice')}>
        <View style={styles.card}>
          <Text style={styles.title}>Term Operations</Text>
          {choices.map(c => (
            <TouchableOpacity key={c.label} style={styles.confirmBtn} onPress={() => chooseOperation(c.op)}>
              <Text style={styles.confirmText}>{c.label}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={styles.cancelBtn} onPress={() => chooseOperation(null)}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (mode === 'confirm') {
    return (
      <View key="confirm" style={styles.backdrop} onLayout={() => reassertPenBlock('confirm')}>
        <View style={styles.card}>
          <Text style={styles.title}>Term Definition</Text>
          <Text style={styles.messageText}>{message}</Text>
          <TouchableOpacity style={styles.confirmBtn} onPress={() => resolveConfirm(true)}>
            <Text style={styles.confirmText}>{confirmLabel}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.cancelBtn} onPress={() => resolveConfirm(false)}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // mode === 'picker'
  return (
    <View key="picker" style={styles.backdrop} onLayout={() => reassertPenBlock('picker')}>
      <View style={[styles.card, styles.pickerCard]}>
        <Text style={styles.title}>Terms</Text>
        <View style={styles.section}>
        <Text style={styles.sectionTitle}>Insert reference to a term</Text>
        {symbols.length === 0 && <Text style={styles.messageText}>No terms defined yet.</Text>}
        <ScrollView style={styles.pickerList}>
          {symbols.map((sym, i) => (
            <TouchableOpacity
              key={sym.id}
              style={styles.row}
              onPress={() => selectSymbol(sym.id)}>
              {sym.previewPath ? (
                <Image
                  source={{uri: 'file://' + sym.previewPath + '?t=' + cacheBust}}
                  style={styles.preview}
                  resizeMode="contain"
                />
              ) : (
                <Text style={styles.rowText}>
                  {'Term ' + (i + 1) + '  ·  page ' + (sym.defPage + 1)}
                </Text>
              )}
            </TouchableOpacity>
          ))}
        </ScrollView>
        </View>
        <TouchableOpacity style={styles.cancelBtn} onPress={() => chooseAction('orphans')}>
          <Text style={styles.cancelText}>Find orphans</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.cancelBtn} onPress={() => chooseAction('repair')}>
          <Text style={styles.cancelText}>Repair terms</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.cancelBtn} onPress={() => selectSymbol(null)}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  highlightBackdrop: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  spotlightDim: {
    position: 'absolute',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  card: {
    width: 320,
    maxHeight: 480,
    paddingHorizontal: 24,
    paddingVertical: 18,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#000000',
    backgroundColor: '#ffffff',
    alignItems: 'stretch',
    gap: 12,
  },
  busyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#000000',
    backgroundColor: '#ffffff',
  },
  title: {fontSize: 18, fontWeight: '700', color: '#000000', textAlign: 'center'},
  sub: {marginLeft: 10, fontSize: 15, color: '#000000'},
  messageText: {fontSize: 15, color: '#000000', textAlign: 'center'},
  // B-082: like the result lists — the card grows to 85% of the screen,
  // then the list shrinks and scrolls; the buttons stay inside the card.
  pickerCard: {maxHeight: Dimensions.get('window').height * 0.85},
  pickerList: {flexShrink: 1},
  row: {
    paddingVertical: 8,
    paddingHorizontal: 8,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#cccccc',
    borderRadius: 8,
  },
  rowText: {fontSize: 16, color: '#000000'},
  // CR-055: frames the term picker apart from the buttons below it.
  section: {flexShrink: 1, borderWidth: 1, borderColor: '#bbbbbb', borderRadius: 10, padding: 8, marginVertical: 10},
  sectionTitle: {fontSize: 15, color: '#000000', textAlign: 'center', marginBottom: 8}, // same font as the buttons
  preview: {width: 120, height: 80},
  cancelBtn: {
    borderWidth: 1,
    borderColor: '#000000',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  cancelText: {fontSize: 15, color: '#000000'},
  confirmBtn: {
    borderWidth: 1,
    borderColor: '#000000',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#000000',
  },
  confirmText: {fontSize: 15, color: '#ffffff', fontWeight: '700'},
  // CR-001: card hugs the fixed-width strips; card padding gives equal
  // margins on both sides (+4 for the 2px border).
  resultsCard: {width: PAGE_COL_W + STRIP_W + 2 * 24 + 4, maxHeight: Dimensions.get('window').height * 0.85},
  resultsBar: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  resultsAge: {fontSize: 14, color: '#000000'},
  smallBtn: {borderWidth: 1, borderColor: '#000000', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 14},
  resultsList: {flexShrink: 1},
  resultsGroup: {paddingBottom: 12, gap: 4},
  resultsHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#dddddd', paddingHorizontal: 10, paddingVertical: 4,
  },
  resultsRow: {flexDirection: 'row', alignItems: 'center', paddingVertical: 6},
  resultsRowSep: {borderTopWidth: 1, borderTopColor: '#888888'},
  resultsPage: {fontSize: 14, color: '#000000'},
  resultsPageCol: {width: PAGE_COL_W, fontSize: 14, color: '#000000'},
});
