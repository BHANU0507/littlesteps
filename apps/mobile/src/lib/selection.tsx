import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useMyChildren, useMyClasses } from '../api/queries';
import type { Child, ClassRow } from './types';

/** Which class (teacher) or child (parent) the user is currently looking at. */
interface SelectionState {
  classes: ClassRow[];
  classId: string | null;
  setClassId: (id: string | null) => void;
  children: Child[];
  childId: string | null;
  setChildId: (id: string | null) => void;
  child: Child | null;
  /** Still loading the class / child list for the active workspace. */
  listsLoading: boolean;
}

const Ctx = createContext<SelectionState | null>(null);
const EMPTY_C: ClassRow[] = [];
const EMPTY_K: Child[] = [];

export function SelectionProvider({ children: node }: { children: ReactNode }) {
  const classQ = useMyClasses();
  const kidQ = useMyChildren();
  const classes = classQ.data ?? EMPTY_C;
  const kids = kidQ.data ?? EMPTY_K;
  const [classId, setClassId] = useState<string | null>(null);
  const [childId, setChildId] = useState<string | null>(null);

  // After switching school/role (or a class being archived) the old pick may not exist any more.
  useEffect(() => {
    if (!classes.some((c) => c.id === classId)) setClassId(classes[0]?.id ?? null);
  }, [classes, classId]);
  useEffect(() => {
    if (!kids.some((k) => k.id === childId)) setChildId(kids[0]?.id ?? null);
  }, [kids, childId]);

  const child = kids.find((k) => k.id === childId) ?? null;
  return (
    <Ctx.Provider value={{ classes, classId, setClassId, children: kids, childId, setChildId, child, listsLoading: classQ.isLoading || kidQ.isLoading }}>
      {node}
    </Ctx.Provider>
  );
}

export function useSelection() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useSelection must be used inside SelectionProvider');
  return ctx;
}
