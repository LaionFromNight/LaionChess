import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { setSoundEnabled, setSoundVolume } from '../sound/soundEngine';
import type { UiSettings } from './options';
import { loadSettings, saveSettings } from './storage';
import { SettingsContext } from './useSettings';

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<UiSettings>(loadSettings);
  const initial = useRef(true);

  // Apply accent to <html data-accent> so CSS overrides recolor the whole UI.
  useEffect(() => {
    document.documentElement.dataset.accent = settings.accent;
  }, [settings.accent]);

  // Sync the sound engine with the settings (toggle + volume), LC-116.
  useEffect(() => {
    setSoundEnabled(settings.soundEnabled);
    setSoundVolume(settings.soundVolume);
  }, [settings.soundEnabled, settings.soundVolume]);

  // Persist on change.
  useEffect(() => {
    if (initial.current) { initial.current = false; return; }
    saveSettings(settings);
  }, [settings]);

  const setSetting = useCallback(<K extends keyof UiSettings>(key: K, value: UiSettings[K]) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  }, []);

  const value = useMemo(() => ({ settings, setSetting }), [settings, setSetting]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}
