import { BellButton } from '../../components/HeaderButtons';
import { PhotoGrid } from '../../components/PhotoGrid';
import { ChildPicker } from '../../components/Pickers';
import { P, Screen } from '../../components/ui';
import { usePhotos } from '../../api/queries';
import { useSelection } from '../../lib/selection';

export default function ParentPhotos() {
  const { child, childId } = useSelection();
  const photos = usePhotos({ childId });
  return (
    <Screen title="Photos" subtitle={child ? `${child.first_name}'s moments` : undefined} icon="gallery" tone="pink"
      right={<BellButton />} refreshing={photos.isFetching} onRefresh={() => photos.refetch()}>
      <ChildPicker />
      <P muted>Only photos your child is tagged in. Links expire after an hour for privacy.</P>
      <PhotoGrid photos={photos.data ?? []} loading={photos.isLoading} />
    </Screen>
  );
}
