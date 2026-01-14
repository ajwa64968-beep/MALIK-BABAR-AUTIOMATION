import { VoiceOption, VoiceGender, VoiceStyle } from './types';

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: 'male-neural-d',
    name: 'Neural Male (en-US-Neural2-D)',
    gender: VoiceGender.MALE,
    style: VoiceStyle.PROFESSIONAL,
    apiVoice: 'Puck' // Swapped from Kore to Puck (Masculine)
  },
  {
    id: 'female-neural-f',
    name: 'Neural Female (en-US-Neural2-F)',
    gender: VoiceGender.FEMALE,
    style: VoiceStyle.DOCUMENTARY,
    apiVoice: 'Kore' // Swapped from Puck to Kore (Feminine)
  },
  {
    id: 'male-narrator',
    name: 'David (YouTube Host)',
    gender: VoiceGender.MALE,
    style: VoiceStyle.YOUTUBE,
    apiVoice: 'Fenrir'
  },
  {
    id: 'female-storyteller',
    name: 'Emily (Storyteller)',
    gender: VoiceGender.FEMALE,
    style: VoiceStyle.NARRATION,
    apiVoice: 'Zephyr'
  },
  {
    id: 'male-classic',
    name: 'George (Classic Radio)',
    gender: VoiceGender.MALE,
    style: VoiceStyle.PROFESSIONAL,
    apiVoice: 'Charon'
  }
];

export const MAX_WORDS = 20000;
