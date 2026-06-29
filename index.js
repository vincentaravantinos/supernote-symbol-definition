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
    if (id === BTN_DEFINE_ID || id === BTN_RENAME_ID) {
      handleLassoButton(id);
    } else if (id === BTN_USE_ID) {
      handleSidebarButton();
    }
  },
});
console.log(`${LOG} registerButtonListener done`);

// Motion listener: only finger (toolType=1) ACTION_DOWN (action=0) is forwarded.
try {
  PluginManager.registerMotionListener(1, {
    onMsg: m => {
      if (m?.action === 0) console.log(`${LOG} MOTION action=0 toolType=${m?.toolType} x=${m?.x} y=${m?.y}`);
      if (m?.action === 0 && m?.toolType === 1) onMotionDown(m.x ?? 0, m.y ?? 0);
    },
  });
  console.log(`${LOG} registerMotionListener done`);
} catch (e) {
  console.log(`${LOG} registerMotionListener failed: ${e}`);
}
