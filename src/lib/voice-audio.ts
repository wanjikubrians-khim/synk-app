export const UNIVERSAL_AUDIO_MIME_CANDIDATES = [
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
  'audio/aac',
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/ogg',
] as const;

const UNIVERSALLY_PLAYABLE_BASES = new Set([
  'audio/mp4',
  'audio/mpeg',
  'audio/aac',
  'audio/x-m4a',
  'audio/m4a',
  'audio/wav',
  'audio/wave',
]);

const TARGET_WAV_SAMPLE_RATE = 16000;
const MAX_TRANSCODED_WAV_BYTES = 4.8 * 1024 * 1024;

export function getBaseMime(mime?: string | null): string {
  return (mime || '').split(';')[0].trim().toLowerCase();
}

export function isUniversallyPlayableMime(mime?: string | null): boolean {
  return UNIVERSALLY_PLAYABLE_BASES.has(getBaseMime(mime));
}

/**
 * Picks the best MediaRecorder MIME type for cross-platform voice notes.
 * Prioritizes audio/mp4 (AAC) because it plays natively on both iPhone Safari
 * and Android Chrome/WebView, falling back to WebM/OGG only when MP4 is unsupported.
 */
export function pickUniversalAudioMime(
  isTypeSupported?: (mime: string) => boolean
): string | undefined {
  const checker =
    isTypeSupported ||
    (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
      ? (type: string) => MediaRecorder.isTypeSupported(type)
      : null);

  if (!checker) return undefined;
  return UNIVERSAL_AUDIO_MIME_CANDIDATES.find((type) => {
    try {
      return checker(type);
    } catch {
      return false;
    }
  });
}

export function downsampleMono(
  samples: Float32Array,
  sourceRate: number,
  targetRate: number
): Float32Array {
  if (!Number.isFinite(sourceRate) || !Number.isFinite(targetRate) || sourceRate <= targetRate) {
    return samples;
  }
  const ratio = sourceRate / targetRate;
  const outLength = Math.max(1, Math.round(samples.length / ratio));
  const output = new Float32Array(outLength);

  for (let i = 0; i < outLength; i += 1) {
    const srcIndex = i * ratio;
    const low = Math.floor(srcIndex);
    const high = Math.min(samples.length - 1, low + 1);
    const frac = srcIndex - low;
    output[i] = samples[low] * (1 - frac) + samples[high] * frac;
  }
  return output;
}

/**
 * Encodes mono Float32 PCM samples (-1..1) into a standard 16-bit PCM RIFF/WAV ArrayBuffer.
 */
export function encodeMonoPcm16WavBuffer(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return buffer;
}

/**
 * Ensures a recorded voice blob plays on BOTH iPhone Safari and Android.
 * - If already MP4/AAC/MP3/WAV, returns as-is with zero overhead.
 * - If recorded as WebM/OGG (e.g. older Android WebViews), transcodes client-side
 *   to compact 16kHz mono WAV (audio/wav) so iPhones can play it natively.
 */
export async function prepareUniversalVoiceBlob(blob: Blob): Promise<Blob> {
  if (!blob || blob.size === 0) return blob;
  if (isUniversallyPlayableMime(blob.type)) return blob;
  if (typeof window === 'undefined') return blob;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return blob;

  let ctx: AudioContext | null = null;
  try {
    const arrayBuffer = await blob.arrayBuffer();
    ctx = new AudioCtx();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));

    // Mix down to mono
    const length = audioBuffer.length;
    const mono = new Float32Array(length);
    const channelCount = Math.max(1, audioBuffer.numberOfChannels);
    for (let ch = 0; ch < channelCount; ch += 1) {
      const channelData = audioBuffer.getChannelData(ch);
      for (let i = 0; i < length; i += 1) {
        mono[i] += channelData[i] / channelCount;
      }
    }

    const resampled = downsampleMono(mono, audioBuffer.sampleRate, TARGET_WAV_SAMPLE_RATE);
    const finalRate = Math.min(audioBuffer.sampleRate, TARGET_WAV_SAMPLE_RATE);
    const wavBuffer = encodeMonoPcm16WavBuffer(resampled, finalRate);

    if (wavBuffer.byteLength > MAX_TRANSCODED_WAV_BYTES) {
      return blob;
    }

    return new Blob([wavBuffer], { type: 'audio/wav' });
  } catch {
    return blob;
  } finally {
    if (ctx) {
      void ctx.close().catch(() => {});
    }
  }
}

export function isWebmAudioPath(audioPath: string): boolean {
  const cleanPath = (audioPath || '').split('?')[0].toLowerCase();
  return cleanPath.endsWith('.webm');
}
