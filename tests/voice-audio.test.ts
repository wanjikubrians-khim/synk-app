import { describe, expect, it } from 'vitest';
import {
  downsampleMono,
  encodeMonoPcm16WavBuffer,
  isUniversallyPlayableMime,
  isWebmAudioPath,
  pickUniversalAudioMime,
} from '@/lib/voice-audio';

describe('voice-audio helpers', () => {
  it('prefers audio/mp4 over audio/webm when both are supported', () => {
    const supported = new Set(['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm']);
    expect(pickUniversalAudioMime((mime) => supported.has(mime))).toBe('audio/mp4');
  });

  it('falls back to audio/webm when audio/mp4 is unsupported', () => {
    const supported = new Set(['audio/webm;codecs=opus', 'audio/webm']);
    expect(pickUniversalAudioMime((mime) => supported.has(mime))).toBe('audio/webm;codecs=opus');
  });

  it('identifies universally playable MIME types vs WebM/OGG', () => {
    expect(isUniversallyPlayableMime('audio/mp4;codecs=mp4a.40.2')).toBe(true);
    expect(isUniversallyPlayableMime('audio/wav')).toBe(true);
    expect(isUniversallyPlayableMime('audio/webm;codecs=opus')).toBe(false);
    expect(isUniversallyPlayableMime('audio/ogg')).toBe(false);
  });

  it('downsamples audio cleanly and writes a valid RIFF/WAVE PCM16 buffer', () => {
    const src = new Float32Array(4800);
    for (let i = 0; i < src.length; i += 1) {
      src[i] = Math.sin((2 * Math.PI * 440 * i) / 48000) * 0.5;
    }

    const down = downsampleMono(src, 48000, 16000);
    expect(down.length).toBe(1600);

    const wav = encodeMonoPcm16WavBuffer(down, 16000);
    expect(wav.byteLength).toBe(44 + 1600 * 2);

    const view = new DataView(wav);
    const riff = String.fromCharCode(
      view.getUint8(0),
      view.getUint8(1),
      view.getUint8(2),
      view.getUint8(3)
    );
    const wave = String.fromCharCode(
      view.getUint8(8),
      view.getUint8(9),
      view.getUint8(10),
      view.getUint8(11)
    );
    expect(riff).toBe('RIFF');
    expect(wave).toBe('WAVE');
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(16000); // sampleRate
    expect(view.getUint16(34, true)).toBe(16); // bitsPerSample
  });

  it('detects webm paths even with query parameters', () => {
    expect(isWebmAudioPath('space/user/id.webm')).toBe(true);
    expect(isWebmAudioPath('https://cdn.example/a.webm?token=123')).toBe(true);
    expect(isWebmAudioPath('space/user/id.mp4')).toBe(false);
  });
});
