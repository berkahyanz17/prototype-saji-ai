// Sound placeholders. No audio files and no player are included yet.
//
// To add sounds later:
//  1. Put your files in assets/sounds/ (for example tap.mp3, success.mp3, bgm-main.mp3).
//  2. Install an audio package (expo-audio for this SDK) and implement the TODOs below.
//  3. Register each file in the two lists below. The app already calls playSfx(...)
//     and keeps the on/off and volume settings in sync.

export type SfxName = 'tap' | 'add' | 'success' | 'error' | 'pop';

export type SoundSettings = {
  bgmOn: boolean;
  bgmVolume: number; // 0-100
  sfxOn: boolean;
  sfxVolume: number; // 0-100
};

export const DEFAULT_SOUND: SoundSettings = {
  bgmOn: true,
  bgmVolume: 50,
  sfxOn: true,
  sfxVolume: 80,
};

// Register your files here, for example:
// const SFX_FILES: Record<SfxName, number> = {
//   tap: require('../assets/sounds/tap.mp3'),
//   add: require('../assets/sounds/add.mp3'),
//   success: require('../assets/sounds/success.mp3'),
//   error: require('../assets/sounds/error.mp3'),
//   pop: require('../assets/sounds/pop.mp3'),
// };
// const BGM_FILE = require('../assets/sounds/bgm-main.mp3');

let current: SoundSettings = DEFAULT_SOUND;
let bgmRunning = false;

export function configureSound(settings: SoundSettings) {
  current = settings;
  const shouldPlay = settings.bgmOn && settings.bgmVolume > 0;
  if (shouldPlay !== bgmRunning) {
    bgmRunning = shouldPlay;
    // TODO: start (looping) or stop the background music here
  }
  // TODO: when the music is playing, apply the volume: current.bgmVolume / 100
}

export function playSfx(_name: SfxName) {
  if (!current.sfxOn || current.sfxVolume <= 0) return;
  // TODO: play SFX_FILES[_name] at volume current.sfxVolume / 100
}