import { View } from 'react-native';
import { PopWhen } from './anim';
import { KidIcon, type IconName } from './KidIcon';

/** Colourful tab icon that pops when its tab becomes active. */
export const tabIcon = (name: IconName) =>
  function Icon({ focused }: { focused: boolean }) {
    return (
      <PopWhen active={focused}>
        <View style={{ opacity: focused ? 1 : 0.5 }}>
          <KidIcon name={name} size={focused ? 32 : 28} />
        </View>
      </PopWhen>
    );
  };
