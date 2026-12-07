module.exports = {
  preset: 'react-native',
  // CR-048: plugin code runs against a world model of the tablet instead
  // of the real SDK (software-in-the-loop) — see test/fakes/snPluginLib.ts.
  moduleNameMapper: {'^sn-plugin-lib$': '<rootDir>/test/fakes/snPluginLib.ts'},
  setupFiles: ['<rootDir>/test/setup.ts'],
  testMatch: ['<rootDir>/test/**/*.test.ts?(x)'],
};
