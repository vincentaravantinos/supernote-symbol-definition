/**
 * @format
 */

import {AppRegistry, Image} from 'react-native';
import {name as appName} from './app.json';
import App from './App';
import {handleLassoButton, handleSidebarButton, onMotionDown} from './src/index';
import {PluginManager} from 'sn-plugin-lib';
import {
  LOG,
  BUILD_TAG,
  BTN_DEFINE_ID, BTN_DEFINE_NAME,
  BTN_GOTO_ID,   BTN_GOTO_NAME,
  BTN_RENAME_ID, BTN_RENAME_NAME,
  BTN_USE_ID,    BTN_USE_NAME,
} from './src/constants';

AppRegistry.registerComponent(appName, () => App);

PluginManager.init();
console.log(`${LOG} init build=${BUILD_TAG}`);

const icon = Image.resolveAssetSource(require('./assets/icon.png')).uri;

PluginManager.registerButton(2, ['NOTE'], {
  id: BTN_DEFINE_ID, name: BTN_DEFINE_NAME, icon,
  editDataTypes: [0, 1, 2, 3, 4, 5], showType: 0,
}).then(
  res => console.log(`${LOG} registerButton DEFINE:`, res),
  err => console.log(`${LOG} registerButton DEFINE err:`, err),
);
PluginManager.registerButton(2, ['NOTE'], {
  id: BTN_GOTO_ID, name: BTN_GOTO_NAME, icon,
  editDataTypes: [0, 1, 2, 3, 4, 5], showType: 0,
}).then(
  res => console.log(`${LOG} registerButton GOTO:`, res),
  err => console.log(`${LOG} registerButton GOTO err:`, err),
);
PluginManager.registerButton(2, ['NOTE'], {
  id: BTN_RENAME_ID, name: BTN_RENAME_NAME, icon,
  editDataTypes: [0, 1, 2, 3, 4, 5], showType: 0,
}).then(
  res => console.log(`${LOG} registerButton RENAME:`, res),
  err => console.log(`${LOG} registerButton RENAME err:`, err),
);
PluginManager.registerButton(1, ['NOTE'], {
  id: BTN_USE_ID, name: BTN_USE_NAME, icon,
  editDataTypes: [0, 1, 2, 3, 4, 5], showType: 0,
}).then(
  res => console.log(`${LOG} registerButton USE (sidebar):`, res),
  err => console.log(`${LOG} registerButton USE (sidebar) err:`, err),
);

PluginManager.registerButtonListener({
  onButtonPress: event => {
    console.log(`${LOG} onButtonPress id=${event?.id} name=${event?.name}`);
    const id = event?.id;
    if (id === BTN_DEFINE_ID || id === BTN_GOTO_ID || id === BTN_RENAME_ID) {
      handleLassoButton(id);
    } else if (id === BTN_USE_ID) {
      handleSidebarButton();
    }
  },
});
console.log(`${LOG} registerButtonListener done`);

// Motion listener: ACTION_DOWN (0) dispatches by toolType (1=finger, 2=pen).
// Phase 4 will wire this to the highlight flow.
try {
  PluginManager.registerMotionListener(1, {
    onMsg: m => {
      if (m?.action === 0) onMotionDown(m?.toolType ?? 0);
    },
  });
  console.log(`${LOG} registerMotionListener done`);
} catch (e) {
  console.log(`${LOG} registerMotionListener failed: ${e}`);
}
