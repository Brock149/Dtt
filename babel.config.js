module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // Must be listed last. Needed because newArchEnabled is false (Reanimated 3).
    plugins: ['react-native-reanimated/plugin'],
  };
};
