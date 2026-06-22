/**
 * Plugin view — busy overlay + spike 0.3 interactive Touchable.
 * @format
 */

import React from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {PluginManager} from 'sn-plugin-lib';
import {LOG} from './src/constants';

function App(): React.JSX.Element {
  return (
    <View style={styles.backdrop}>
      <View style={styles.card}>
        <Text style={styles.title}>Symbol Definition</Text>
        <Text style={styles.sub}>Working…</Text>
        {/* SPIKE 0.3: does a Touchable in the plugin view receive taps? */}
        <TouchableOpacity
          style={styles.btn}
          onPress={() => {
            console.log(`${LOG} SPIKE 0.3: Touchable tapped — interactive plugin view works`);
            PluginManager.closePluginView();
          }}>
          <Text style={styles.btnText}>Tap me (spike 0.3)</Text>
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
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#000000',
    backgroundColor: '#ffffff',
    gap: 12,
  },
  title: {fontSize: 18, fontWeight: '700', color: '#000000'},
  sub: {fontSize: 15, color: '#000000'},
  btn: {
    borderWidth: 1,
    borderColor: '#000000',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  btnText: {fontSize: 15, color: '#000000'},
});

export default App;
