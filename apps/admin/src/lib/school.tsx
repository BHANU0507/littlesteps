'use client';
import type { MySchool } from '@littlesteps/api';
import { createContext, useContext } from 'react';

export const SchoolCtx = createContext<MySchool | null>(null);
export function useSchool(): MySchool {
  const s = useContext(SchoolCtx);
  if (!s) throw new Error('useSchool must be used inside a school page');
  return s;
}
