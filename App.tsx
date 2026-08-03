/**
 * Plugin view — busy overlay and symbol picker.
 * @format
 */

import React, {useState, useEffect} from 'react';
import {Dimensions, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {getPickerState, setPickerListener, selectSymbol, dismissMessage, resolveConfirm, dismissHighlight, HighlightRect} from './src/logic/pickerBridge';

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

export default function App(): React.JSX.Element | null {
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    setPickerListener(() => forceUpdate(n => n + 1));
    return () => setPickerListener(null);
  }, []);

  const {mode, symbols, cacheBust, message, highlightRects, confirmLabel} = getPickerState();

  if (mode === 'idle') return null;

  if (mode === 'highlight') {
    const {width: winW, height: winH} = Dimensions.get('window');
    const bands = computeSpotlightBands(highlightRects, winW, winH);
    return (
      <TouchableOpacity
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
          <Text style={styles.title}>Symbol Definition</Text>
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
          <Text style={styles.title}>Symbol Definition</Text>
          <Text style={styles.sub}>{message}</Text>
        </View>
      </View>
    );
  }

  if (mode === 'message') {
    return (
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Symbol Definition</Text>
          <Text style={styles.messageText}>{message}</Text>
          <TouchableOpacity style={styles.cancelBtn} onPress={() => dismissMessage()}>
            <Text style={styles.cancelText}>OK</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (mode === 'confirm') {
    return (
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Symbol Definition</Text>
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
    <View style={styles.backdrop}>
      <View style={styles.card}>
        <Text style={styles.title}>Insert symbol</Text>
        <ScrollView style={styles.list}>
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
                  {'Symbol ' + (i + 1) + '  ·  page ' + (sym.defPage + 1)}
                </Text>
              )}
            </TouchableOpacity>
          ))}
        </ScrollView>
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
  list: {maxHeight: 320},
  row: {
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#cccccc',
  },
  rowText: {fontSize: 16, color: '#000000'},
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
});
