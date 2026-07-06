/**
 * @format
 */

import {AppRegistry, Image} from 'react-native';
import {name as appName} from './app.json';
import App from './App';
import {handleLassoButton, handleSidebarButton, onMotionDown, onMotionUp} from './src/index';
import {cleanupPluginDir} from './src/utils/fileStorage';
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
PluginManager.getPluginDirPath().then(dir => { if (dir) cleanupPluginDir(dir); }).catch(() => {});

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

// Motion listener: finger (toolType=1) ACTION_DOWN records page; ACTION_UP does the work.
// Two-finger gestures (page turns) are skipped entirely: action=261 (POINTER_DOWN for the
// second finger) sets _multiTouchActive so the subsequent action=1 is a no-op. This prevents
// getElements from being called while native is mid-page-transition (B-007, B-008).
let _multiTouchActive = false;
try {
  PluginManager.registerMotionListener(1, {
    onMsg: m => {
      if (m?.toolType !== 1) return;
      if (m?.action === 0)   { _multiTouchActive = false; onMotionDown(); return; }
      if (m?.action === 261) { _multiTouchActive = true;  return; }
      if (m?.action === 1)   {
        if (_multiTouchActive) { _multiTouchActive = false; return; }
        onMotionUp(m.x ?? 0, m.y ?? 0);
      }
    },
  });
  console.log(`${LOG} registerMotionListener done`);
} catch (e) {
  console.log(`${LOG} registerMotionListener failed: ${e}`);
}
