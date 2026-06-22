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

// SPIKE 0.1: register three lasso-toolbar buttons. Do all three appear?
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

// SPIKE 0.2: register a sidebar button (type 1). Does it appear and fire?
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

// SPIKE 0.8/0.9: motion listener — ACTION_DOWN (action=0) dispatches by
// toolType: 2=pen (0.8 pending-highlight path), 1=finger (0.9 Promise.all path).
// ACTION_UP (1) / MOVE (2) / CANCEL (3) ignored.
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
