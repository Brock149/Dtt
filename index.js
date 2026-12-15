/**
 * Entry — never load Reanimated inside Expo Go (NativeProxy.initHybrid NPE).
 */
import Constants from 'expo-constants';

const isExpoGo = Constants.appOwnership === 'expo';

if (isExpoGo) {
  require('./ExpoGoBlocked');
} else {
  require('react-native-reanimated');
  require('expo-router/entry');
}
