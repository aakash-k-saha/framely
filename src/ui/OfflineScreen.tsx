import { Image, StyleSheet, View } from 'react-native';
import type { ApiError } from '../data/errors';
import { ErrorNotice } from './ErrorNotice';
import { samplePhoto } from './samples';
import { photoGlass, radius } from './theme';

/**
 * Shown when Framely can't reach its server (D-2): the error full screen with Try again. No
 * saved copy of anything is shown instead.
 */
export function OfflineScreen({ error, onRetry, insets }: { error: ApiError; onRetry: () => void; insets: { top: number; bottom: number } }) {
  return (
    <View style={styles.root}>
      <Image source={{ uri: samplePhoto('reddress').uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      <View style={[StyleSheet.absoluteFill, styles.shade]} />
      <View style={[styles.card, photoGlass(), { marginBottom: insets.bottom + 24 }]}>
        <ErrorNotice error={error} onRetry={onRetry} onDark />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0E0E10', paddingHorizontal: 20 },
  shade: { backgroundColor: 'rgba(8,8,10,0.6)' },
  card: { borderRadius: radius.lg, padding: 22 },
});
