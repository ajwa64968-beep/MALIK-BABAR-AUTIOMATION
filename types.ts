
export enum VoiceStyle {
  PROFESSIONAL = 'Deep, Calm, Professional, Old Radio Style',
  DOCUMENTARY = 'Soft, Clear, Documentary Style',
  NARRATION = 'Engaging, Clear, Storytelling Narration',
  YOUTUBE = 'Energetic, High-Pace YouTube Voice',
  AUDIOBOOK = 'Steady, Captivating Audiobook Voice'
}

export enum VoiceGender {
  MALE = 'Male',
  FEMALE = 'Female'
}

export interface VoiceOption {
  id: string;
  name: string;
  gender: VoiceGender;
  style: VoiceStyle;
  apiVoice: string; // Internal mapping to Kore, Puck, etc.
}

export interface GenerationStatus {
  loading: boolean;
  progress: number;
  error: string | null;
  audioUrl: string | null;
}
