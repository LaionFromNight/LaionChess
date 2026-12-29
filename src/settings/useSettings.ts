import { createContext, useContext } from 'react';
import type { UiSettings } from './options';

export interface SettingsContextValue {
  settings: UiSettings;
  setSetting: <K extends keyof UiSettings>(key: K, value: UiSettings[K]) => void;
}

export const SettingsContext = createContext<SettingsContextValue | null>(null);

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within a SettingsProvider');
  return ctx;
}
