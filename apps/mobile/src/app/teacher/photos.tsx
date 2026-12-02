import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';
import { BellButton } from '../../components/HeaderButtons';
import { PhotoGrid } from '../../components/PhotoGrid';
import { ClassPicker } from '../../components/Pickers';
import { Avatar, Button, Card, CardTitle, Chip, Chips, ErrorText, Field, Label, P, Screen } from '../../components/ui';
import { useClassChildren, usePhotos, useUploadPhoto } from '../../api/queries';
import { pickImage, type PickedImage } from '../../lib/pickImage';
import { useSelection } from '../../lib/selection';

export default function TeacherPhotos() {
  const { classId } = useSelection();
  const kids = useClassChildren(classId);
  const photos = usePhotos({ classId });
  const upload = useUploadPhoto();
  const [img, setImg] = useState<PickedImage | null>(null);
  const [caption, setCaption] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  async function pick(src: 'camera' | 'library') {
    try { const r = await pickImage(src); if (r) { setImg(r); setMsg(null); } }
    catch (e) { setMsg((e as Error).message); }
  }

  function post() {
    if (!img || !classId) return;
    upload.mutate(
      { uri: img.uri, mimeType: img.mimeType ?? undefined, caption, classId, childIds: tags },
      { onSuccess: () => { setImg(null); setCaption(''); setTags([]); setMsg('Posted! Only tagged families can see it.'); } },
    );
  }

  return (
    <Screen title="Photos" subtitle="Share today's moments" icon="camera" tone="pink" right={<BellButton />}
      refreshing={photos.isFetching} onRefresh={() => photos.refetch()}>
      <ClassPicker />
      <Card>
        <CardTitle icon="camera">Post a moment</CardTitle>
        {img ? (
          <Image source={{ uri: img.uri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 20, marginBottom: 8 }} contentFit="cover" />
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Button label="Camera" icon="camera" tone="pink" onPress={() => pick('camera')} /></View>
          <View style={{ flex: 1 }}><Button label="Gallery" icon="gallery" tone="sky" onPress={() => pick('library')} /></View>
        </View>
        <Field label="Caption" value={caption} onChangeText={setCaption} maxLength={300} placeholder="Splashing in the water table!" />
        <Label>Who's in the photo? (only their families see it)</Label>
        <Chips>
          {(kids.data ?? []).map((k) => (
            <Chip
              key={k.id}
              label={k.photo_consent ? k.first_name : `${k.first_name} · no consent`}
              on={tags.includes(k.id)}
              leading={<Avatar id={k.id} name={k.first_name} size={24} />}
              onPress={() => k.photo_consent && setTags((t) => (t.includes(k.id) ? t.filter((x) => x !== k.id) : [...t, k.id]))}
            />
          ))}
        </Chips>
        <ErrorText error={upload.error} />
        {msg ? <P muted>{msg}</P> : null}
        <Button label="Post to families" icon="send" onPress={post} loading={upload.isPending} disabled={!img || !tags.length} />
      </Card>
      <PhotoGrid photos={photos.data ?? []} loading={photos.isLoading} />
    </Screen>
  );
}
