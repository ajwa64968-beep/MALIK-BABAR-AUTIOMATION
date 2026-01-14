
export function decodeBase64(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

/**
 * Converts an AudioBuffer to a Blob (WAV format) for downloading.
 */
export function audioBufferToWav(buffer: AudioBuffer): Blob {
  const length = buffer.length * buffer.numberOfChannels * 2 + 44;
  const out = new ArrayBuffer(length);
  const view = new DataView(out);
  const channels = [];
  let i;
  let sample;
  let offset = 0;
  let pos = 0;

  /* RIFF identifier */
  writeString(view, pos, 'RIFF'); pos += 4;
  /* file length */
  view.setUint32(pos, length - 8, true); pos += 4;
  /* RIFF type */
  writeString(view, pos, 'WAVE'); pos += 4;
  /* format chunk identifier */
  writeString(view, pos, 'fmt '); pos += 4;
  /* format chunk length */
  view.setUint32(pos, 16, true); pos += 4;
  /* sample format (raw) */
  view.setUint16(pos, 1, true); pos += 2;
  /* channel count */
  view.setUint16(pos, buffer.numberOfChannels, true); pos += 2;
  /* sample rate */
  view.setUint32(pos, buffer.sampleRate, true); pos += 4;
  /* byte rate (sample rate * block align) */
  view.setUint32(pos, buffer.sampleRate * 2 * buffer.numberOfChannels, true); pos += 4;
  /* block align (channel count * bytes per sample) */
  view.setUint16(pos, buffer.numberOfChannels * 2, true); pos += 2;
  /* bits per sample */
  view.setUint16(pos, 16, true); pos += 2;
  /* data chunk identifier */
  writeString(view, pos, 'data'); pos += 4;
  /* data chunk length */
  view.setUint32(pos, length - pos - 4, true); pos += 4;

  for (i = 0; i < buffer.numberOfChannels; i++) {
    channels.push(buffer.getChannelData(i));
  }

  while (pos < length) {
    for (i = 0; i < buffer.numberOfChannels; i++) {
      sample = Math.max(-1, Math.min(1, channels[i][offset]));
      sample = (sample < 0 ? sample * 0x8000 : sample * 0x7FFF);
      view.setInt16(pos, sample, true);
      pos += 2;
    }
    offset++;
  }

  return new Blob([out], { type: 'audio/wav' });
}

function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const base64 = (reader.result as string).split(',')[1];
      resolve(base64);
    };
    reader.onerror = (error) => reject(error);
  });
}
