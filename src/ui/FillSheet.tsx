import { Images } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { Pill } from './components/Pill';
import { Sheet } from './components/Sheet';
import { font, type, useTheme } from './theme';

/** Fills an empty frame with a photo from the library. */
export function FillSheet({ open, onClose, onLibrary, bottomInset }: {
  open: boolean; onClose: () => void; onLibrary: () => void; bottomInset: number;
}) {
  const t = useTheme();
  return (
    <Sheet open={open} onClose={onClose} bottomInset={bottomInset}>
      <Text style={[type.title, { color: t.ink }]}>Fill this frame</Text>
      <Text style={[styles.sub, { color: t.muted }]}>Photos are saved to your account, private to you.</Text>
      <Pill label="Choose from Photos" icon={Images} variant="accent" onPress={onLibrary} />
      <View style={{ height: 4 }} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sub: { ...font.medium, fontSize: 14, marginTop: 4, marginBottom: 18 },
});
