/**
 * @format
 */

import {AppRegistry, Image} from 'react-native';
import {name as appName} from './app.json';
import App from './App';
import {handleLassoButton, handleSidebarButton, handleInspectOrphansButton, handleRepairButton, onMotionDown, onMotionUp} from './src/index';
import {cleanupPluginDir} from './src/utils/fileStorage';
import {PluginManager} from 'sn-plugin-lib';
import {
  LOG,
  BUILD_TAG,
  BTN_DEFINE_ID, BTN_DEFINE_NAME,
  BTN_USE_ID,    BTN_USE_NAME,
  BTN_INSPECT_ID, BTN_INSPECT_NAME,
  BTN_USAGES_ID, BTN_USAGES_NAME,
  BTN_ASSIGN_ID, BTN_ASSIGN_NAME,
  BTN_REPAIR_ID, BTN_REPAIR_NAME,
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
  id: BTN_USAGES_ID, name: BTN_USAGES_NAME, icon,
  editDataTypes: [0, 1, 2, 3, 4, 5], showType: 0,
}).then(
  res => console.log(`${LOG} registerButton USAGES:`, res),
  err => console.log(`${LOG} registerButton USAGES err:`, err),
);
PluginManager.registerButton(2, ['NOTE'], {
  id: BTN_ASSIGN_ID, name: BTN_ASSIGN_NAME, icon,
  editDataTypes: [0, 1, 2, 3, 4, 5], showType: 0,
}).then(
  res => console.log(`${LOG} registerButton ASSIGN:`, res),
  err => console.log(`${LOG} registerButton ASSIGN err:`, err),
);
PluginManager.registerButton(1, ['NOTE'], {
  id: BTN_USE_ID, name: BTN_USE_NAME, icon,
  editDataTypes: [0, 1, 2, 3, 4, 5], showType: 0,
}).then(
  res => console.log(`${LOG} registerButton USE (sidebar):`, res),
  err => console.log(`${LOG} registerButton USE (sidebar) err:`, err),
);
PluginManager.registerButton(1, ['NOTE'], {
  id: BTN_INSPECT_ID, name: BTN_INSPECT_NAME, icon,
  editDataTypes: [0, 1, 2, 3, 4, 5], showType: 0,
}).then(
  res => console.log(`${LOG} registerButton INSPECT (sidebar):`, res),
  err => console.log(`${LOG} registerButton INSPECT (sidebar) err:`, err),
);
PluginManager.registerButton(1, ['NOTE'], {
  id: BTN_REPAIR_ID, name: BTN_REPAIR_NAME, icon,
  editDataTypes: [0, 1, 2, 3, 4, 5], showType: 0,
}).then(
  res => console.log(`${LOG} registerButton REPAIR (sidebar):`, res),
  err => console.log(`${LOG} registerButton REPAIR (sidebar) err:`, err),
);

PluginManager.registerButtonListener({
  onButtonPress: event => {
    console.log(`${LOG} onButtonPress id=${event?.id} name=${event?.name}`);
    const id = event?.id;
    if (id === BTN_DEFINE_ID || id === BTN_USAGES_ID || id === BTN_ASSIGN_ID) {
      handleLassoButton(id);
    } else if (id === BTN_USE_ID) {
      handleSidebarButton();
    } else if (id === BTN_INSPECT_ID) {
      handleInspectOrphansButton();
    } else if (id === BTN_REPAIR_ID) {
      handleRepairButton();
    }
  },
});
console.log(`${LOG} registerButtonListener done`);

// Motion listener: finger (toolType=1) ACTION_DOWN records page; ACTION_UP does the work.
// Swipe gestures (page turns) are detected via two independent guards and skipped entirely,
// preventing getElements from being called while native is mid-page-transition (B-007, B-008):
//   Guard A: any MOVE event with pointerCount > 1 → two-finger gesture in progress.
//   Guard B: finger traveled > 80 px from DOWN to UP → swipe, not a tap.
let _multiTouchActive = false;
let _motionX = 0;
let _motionY = 0;
try {
  PluginManager.registerMotionListener(1, {
    onMsg: m => {
      if (m?.toolType !== 1) return;
      if (m?.action === 0) {
        _multiTouchActive = false;
        _motionX = m.x ?? 0;
        _motionY = m.y ?? 0;
        onMotionDown();
        return;
      }
      if (m?.action === 2) {
        if ((m?.pointerCount ?? 1) > 1) _multiTouchActive = true;
        return;
      }
      if (m?.action === 1) {
        const dx = (m.x ?? 0) - _motionX;
        const dy = (m.y ?? 0) - _motionY;
        const isSwipe = _multiTouchActive || (dx * dx + dy * dy) > 80 * 80;
        _multiTouchActive = false;
        if (isSwipe) return;
        onMotionUp(m.x ?? 0, m.y ?? 0);
      }
    },
  });
  console.log(`${LOG} registerMotionListener done`);
} catch (e) {
  console.log(`${LOG} registerMotionListener failed: ${e}`);
}
