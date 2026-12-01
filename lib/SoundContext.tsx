import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { DEFAULT_SOUND, configureSound, type SoundSettings } from './sound';

const KEY = 'saji-sound-v1';

function sanitize(raw: unknown): SoundSettings {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Partial<SoundSettings>;
  const vol = (v: unknown, fallback: number) =>
    typeof v === 'number' && v >= 0 && v <= 100 ? v : fallback;
  return {
    bgmOn: typeof p.bgmOn === 'boolean' ? p.bgmOn : DEFAULT_SOUND.bgmOn,
    bgmVolume: vol(p.bgmVolume, DEFAULT_SOUND.bgmVolume),
    sfxOn: typeof p.sfxOn === 'boolean' ? p.sfxOn : DEFAULT_SOUND.sfxOn,
    sfxVolume: vol(p.sfxVolume, DEFAULT_SOUND.sfxVolume),
  };
}

type SoundState = { sound: SoundSettings; setSound: (s: SoundSettings) => void };

const SoundContext = createContext<SoundState>({
  sound: DEFAULT_SOUND,
  setSound: () => {},
});

export function SoundProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState(false);
  const [sound, setSound] = useState<SoundSettings>(DEFAULT_SOUND);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw) setSound(sanitize(JSON.parse(raw)));
      } catch {
        // keep defaults
      }
      setLoaded(true);
    })();
  }, []);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(KEY, JSON.stringify(sound)).catch(() => {});
  }, [loaded, sound]);

  // Keeps the sound engine in sync with the settings
  useEffect(() => {
    configureSound(sound);
  }, [sound]);

  return <SoundContext.Provider value={{ sound, setSound }}>{children}</SoundContext.Provider>;
}

export const useSound = () => useContext(SoundContext);