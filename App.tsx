/**
 * Plugin view — busy overlay and symbol picker.
 * @format
 */

import React, {useState, useEffect} from 'react';
import {Image, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {getPickerState, setPickerListener, selectSymbol, dismissMessage, resolveConfirm, dismissHighlight} from './src/logic/pickerBridge';

export default function App(): React.JSX.Element | null {
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    setPickerListener(() => forceUpdate(n => n + 1));
    return () => setPickerListener(null);
  }, []);

  const {mode, symbols, cacheBust, message, highlightRect} = getPickerState();

  if (mode === 'idle') return null;

  if (mode === 'highlight') {
    return (
      <TouchableOpacity
        style={styles.highlightBackdrop}
        activeOpacity={1}
        onPress={() => dismissHighlight()}>
        {highlightRect && (
          <View
            style={[
              styles.highlightFrame,
              {
                left: highlightRect.left,
                top: highlightRect.top,
                width: highlightRect.width,
                height: highlightRect.height,
              },
            ]}
          />
        )}
      </TouchableOpacity>
    );
  }

  if (mode === 'busy') {
    return (
      <View style={styles.backdrop}>
        <View style={styles.busyCard}>
          <Text style={styles.title}>Symbol Definition</Text>
          <Text style={styles.sub}>Working…</Text>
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
            <Text style={styles.confirmText}>Create definition</Text>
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
  highlightFrame: {
    position: 'absolute',
    borderWidth: 3,
    borderColor: '#C9C9C9',
    backgroundColor: 'transparent',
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
