import { Image, Text, View } from 'react-native';
import type { Template } from '../core';
import { samplePhoto, SAMPLE_KEYS } from './samples';
import { RN_FONT } from './TextSheet';

/**
 * A template preview drawn with plain views (not Skia), so a long list of them stays light.
 * Frames are filled with sample photos to show the idea; the real design starts empty.
 */
export function TemplateThumb({ tpl, width, offset = 0 }: { tpl: Template; width: number; offset?: number }) {
  const k = width / tpl.width;
  return (
    <View style={{ width, height: tpl.height * k, backgroundColor: tpl.background, overflow: 'hidden' }}>
      {tpl.slots.map((s, i) => (
        <Image key={i} source={{ uri: samplePhoto(SAMPLE_KEYS[(i + offset) % SAMPLE_KEYS.length]).uri }} resizeMode="cover"
          style={{ position: 'absolute', left: (s.x - s.w / 2) * k, top: (s.y - s.h / 2) * k, width: s.w * k, height: s.h * k, transform: [{ rotate: `${s.r ?? 0}deg` }] }} />
      ))}
      {tpl.texts.map((x, i) => (
        <Text key={`t${i}`} numberOfLines={3}
          style={{ position: 'absolute', left: 0, right: 0, top: x.y * k - (x.size * k * x.content.split('\n').length * 1.1) / 2, textAlign: 'center', color: x.color, fontFamily: RN_FONT[x.font], fontSize: x.size * k, lineHeight: x.size * k * 1.1 }}>
          {x.content}
        </Text>
      ))}
    </View>
  );
}
