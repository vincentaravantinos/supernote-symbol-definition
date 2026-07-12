/**
 * Plugin view — busy overlay and symbol picker.
 * @format
 */

import React, {useState, useEffect} from 'react';
import {Image, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {getPickerState, setPickerListener, selectSymbol, dismissOrphans} from './src/logic/pickerBridge';

export default function App(): React.JSX.Element | null {
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    setPickerListener(() => forceUpdate(n => n + 1));
    return () => setPickerListener(null);
  }, []);

  const {mode, symbols, orphans} = getPickerState();

  if (mode === 'idle') return null;

  if (mode === 'busy') {
    return (
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Working…</Text>
        </View>
      </View>
    );
  }

  if (mode === 'orphans') {
    return (
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Orphaned references</Text>
          <ScrollView style={styles.list}>
            {orphans.map((group, i) => (
              <View key={group.symbolId} style={styles.row}>
                <Text style={styles.rowText}>
                  {'Orphaned symbol ' + (i + 1) + '  ·  ' + group.refs.length +
                    ' reference(s)  ·  page(s) ' +
                    group.refs.map(r => r.page + 1).join(', ')}
                </Text>
              </View>
            ))}
          </ScrollView>
          <TouchableOpacity style={styles.cancelBtn} onPress={() => dismissOrphans()}>
            <Text style={styles.cancelText}>Close</Text>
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
                  source={{uri: 'file://' + sym.previewPath}}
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
  title: {fontSize: 18, fontWeight: '700', color: '#000000', textAlign: 'center'},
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
});
