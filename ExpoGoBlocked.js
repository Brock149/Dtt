/**
 * Shown when the project is opened in Expo Go.
 * Must not import react-native-reanimated (that crashes Expo Go).
 */
import { registerRootComponent } from 'expo';
import { StyleSheet, Text, View } from 'react-native';

function ExpoGoBlocked() {
  return (
    <View style={styles.root}>
      <Text style={styles.title}>DTT Match needs the native app</Text>
      <Text style={styles.body}>
        Expo Go cannot run this project (Reanimated crash). Close Expo Go, then from
        the project folder run:
      </Text>
      <Text style={styles.cmd}>npm run android</Text>
      <Text style={styles.hint}>
        That builds/opens the installed DTT Match APK with Metro — never Expo Go.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFF3E0',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: '#1B4332',
    marginBottom: 12,
    textAlign: 'center',
  },
  body: {
    fontSize: 16,
    color: '#1B4332',
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 22,
  },
  cmd: {
    fontSize: 20,
    fontWeight: '800',
    color: '#E76F51',
    backgroundColor: '#fff',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#1B4332',
    overflow: 'hidden',
    marginBottom: 14,
  },
  hint: {
    fontSize: 13,
    color: '#52796F',
    textAlign: 'center',
  },
});

registerRootComponent(ExpoGoBlocked);
