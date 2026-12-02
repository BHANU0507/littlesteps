import { useSelection } from '../lib/selection';
import { Avatar, Chip, Chips } from './ui';

/** Shown only when a teacher has more than one class. */
export function ClassPicker() {
  const { classes, classId, setClassId } = useSelection();
  if (classes.length < 2) return null;
  return (
    <Chips>
      {classes.map((c) => <Chip key={c.id} label={c.name} on={c.id === classId} onPress={() => setClassId(c.id)} />)}
    </Chips>
  );
}

/** Shown only when a parent has more than one child at the school. */
export function ChildPicker() {
  const { children, childId, setChildId } = useSelection();
  if (children.length < 2) return null;
  return (
    <Chips>
      {children.map((c) => (
        <Chip key={c.id} label={c.first_name} on={c.id === childId} onPress={() => setChildId(c.id)}
          leading={<Avatar id={c.id} name={c.first_name} size={24} />} />
      ))}
    </Chips>
  );
}
