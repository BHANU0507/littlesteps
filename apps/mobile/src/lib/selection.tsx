import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useMyChildren, useMyClasses } from '../api/queries';
import type { Child, ClassRow } from './types';

/** Which class (teacher) or child (parent) the user is currently looking at. */
interface SelectionState {
  classes: ClassRow[];
  classId: string | null;
  setClassId: (id: string) => void;
  children: Child[];
  childId: string | null;
  setChildId: (id: string) => void;
  child: Child | null;
}

const Ctx = createContext<SelectionState | null>(null);

export function SelectionProvider({ children: node }: { children: ReactNode }) {
  const { data: classes = [] } = useMyClasses();
  const { data: kids = [] } = useMyChildren();
  const [classId, setClassId] = useState<string | null>(null);
  const [childId, setChildId] = useState<string | null>(null);

  useEffect(() => {
    if (!classId && classes.length) setClassId(classes[0].id);
  }, [classes, classId]);
  useEffect(() => {
    if (!childId && kids.length) setChildId(kids[0].id);
  }, [kids, childId]);

  const child = kids.find((k) => k.id === childId) ?? null;
  return (
    <Ctx.Provider value={{ classes, classId, setClassId, children: kids, childId, setChildId, child }}>
      {node}
    </Ctx.Provider>
  );
}

export function useSelection() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useSelection must be used inside SelectionProvider');
  return ctx;
}
