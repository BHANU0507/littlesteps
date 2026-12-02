import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { niceDate } from '../lib/dates';
import type { Photo } from '../lib/types';
import { colors, fonts } from '../theme';
import { Bouncy, FadeInUp } from './anim';
import { Empty, Loading } from './ui';

/** Polaroid-style grid; tap a photo to open it full screen. */
export function PhotoGrid({ photos, loading }: { photos: Photo[]; loading?: boolean }) {
  const [open, setOpen] = useState<Photo | null>(null);
  if (loading) return <Loading />;
  if (!photos.length) return <Empty icon="camera" text="No photos yet." />;
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 }}>
        {photos.map((p, i) => (
          <FadeInUp key={p.id} index={i} style={{ width: '48%' }}>
            <Bouncy onPress={() => setOpen(p)} accessibilityRole="imagebutton" accessibilityLabel={p.caption ?? 'Photo'}
              style={{ backgroundColor: '#fff', padding: 6, paddingBottom: 8, borderRadius: 18, borderWidth: 2, borderColor: colors.border,
                transform: [{ rotate: i % 3 === 0 ? '-1.5deg' : i % 3 === 1 ? '1.2deg' : '0deg' }] }}>
              <View style={{ aspectRatio: 1, borderRadius: 13, overflow: 'hidden', backgroundColor: colors.soft }}>
                {p.url ? <Image source={{ uri: p.url }} style={{ flex: 1 }} contentFit="cover" transition={200} cachePolicy="memory-disk" /> : null}
              </View>
              <Text numberOfLines={1} style={{ fontFamily: fonts.label, fontSize: 13, color: colors.ink, marginTop: 6, marginHorizontal: 4 }}>
                {p.caption ?? niceDate(p.created_at)}
              </Text>
            </Bouncy>
          </FadeInUp>
        ))}
      </View>
      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <Pressable onPress={() => setOpen(null)} style={{ flex: 1, backgroundColor: 'rgba(27,16,39,0.92)', justifyContent: 'center', padding: 16 }}>
          {open?.url ? <Image source={{ uri: open.url }} style={{ width: '100%', aspectRatio: 1, borderRadius: 20 }} contentFit="contain" /> : null}
          {open?.caption ? <Text style={{ color: '#fff', fontFamily: fonts.heading, fontSize: 20, textAlign: 'center', marginTop: 12 }}>{open.caption}</Text> : null}
          <Text style={{ color: '#fff', opacity: 0.7, fontFamily: fonts.body, textAlign: 'center', marginTop: 4 }}>Tap anywhere to close</Text>
        </Pressable>
      </Modal>
    </>
  );
}
