
import { GoogleGenAI, Modality } from "@google/genai";
import { decodeBase64, decodeAudioData } from "./audioService";
import { VoiceOption } from "../types";

export class GeminiVoiceService {
  private getAI() {
    return new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
  }

  async generateTTS(text: string, voice: VoiceOption, speed: number = 1.0, pitch: number = 1.0): Promise<AudioBuffer> {
    const ai = this.getAI();
    // Embedding style and accent requirements into the prompt for the TTS model
    const prompt = `Convert the following text into high-quality, studio-grade American speech.
    Accent: Clean American English.
    Style: ${voice.style}.
    Parameters: Speed=${speed}x, Pitch=${pitch}x.
    Instructions: No robotic artifacts, human-like breathing and pacing. Safe for YouTube monetization.
    Text: ${text}`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text: prompt }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voice.apiVoice },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) throw new Error("Voice generation failed. Please check your text or try another voice.");

    const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    const bytes = decodeBase64(base64Audio);
    return await decodeAudioData(bytes, audioCtx);
  }

  async convertVoice(audioBase64: string, targetVoice: VoiceOption): Promise<AudioBuffer> {
    const ai = this.getAI();
    const prompt = `Re-voice the provided audio into a clean, studio-quality American ${targetVoice.gender} voice.
    Target Style: ${targetVoice.style}.
    Requirements: Remove background noise, normalize volume, maintain the original emotion and pacing but use the target voice's timbre. 
    Accent: Professional American.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: {
        parts: [
          { inlineData: { data: audioBase64, mimeType: 'audio/mp3' } },
          { text: prompt }
        ]
      },
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: targetVoice.apiVoice },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) throw new Error("Voice conversion failed.");

    const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    const bytes = decodeBase64(base64Audio);
    return await decodeAudioData(bytes, audioCtx);
  }
}

export const geminiVoiceService = new GeminiVoiceService();
