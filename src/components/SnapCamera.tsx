'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, RefreshCw, X } from 'lucide-react';
import { SNAP_MAX_DIMENSION, fitWithin } from '@/lib/message-actions';

type Facing = 'environment' | 'user';

interface SnapCameraProps {
  title: string;
  onCapture: (photo: Blob) => void;
  onPickFromGallery: () => void;
  onClose: () => void;
}

/** Live in-app camera for snaps: viewfinder, shutter, flip and gallery. */
export function SnapCamera({ title, onCapture, onPickFromGallery, onClose }: SnapCameraProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<Facing>('environment');
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [flash, setFlash] = useState(false);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    let cancelled = false;
    const start = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setError('This device can’t open the camera here. Choose a photo from your gallery instead.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        stopStream();
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
        setError(null);
        setIsReady(true);
      } catch (err: unknown) {
        if (cancelled) return;
        const name = err instanceof DOMException ? err.name : '';
        setError(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'Camera access is blocked. Allow camera access for Synk in your settings, or choose a photo from your gallery.'
            : name === 'NotFoundError' || name === 'OverconstrainedError'
              ? 'No camera found on this device. Choose a photo from your gallery instead.'
              : 'Couldn’t start the camera. Choose a photo from your gallery instead.'
        );
      }
    };
    void start();
    return () => {
      cancelled = true;
    };
  }, [facing, stopStream]);

  // Always release the camera when the viewfinder closes
  useEffect(() => stopStream, [stopStream]);

  const flip = () => {
    stopStream(); // many phones can't open two cameras at once
    setIsReady(false);
    setFacing((f) => (f === 'environment' ? 'user' : 'environment'));
  };

  const takePhoto = () => {
    const video = videoRef.current;
    if (!video || !isReady || isCapturing || !video.videoWidth) return;
    setIsCapturing(true);
    setFlash(true);
    setTimeout(() => setFlash(false), 160);

    const { width, height } = fitWithin(video.videoWidth, video.videoHeight, SNAP_MAX_DIMENSION);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setIsCapturing(false);
      setError('Couldn’t take the photo. Please try again.');
      return;
    }
    if (facing === 'user') {
      // Save selfies the way they looked in the mirrored viewfinder
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        setIsCapturing(false);
        if (!blob) {
          setError('Couldn’t take the photo. Please try again.');
          return;
        }
        stopStream();
        onCapture(blob);
      },
      'image/jpeg',
      0.82
    );
  };

  return (
    <div className="fixed inset-0 z-[200] bg-black flex flex-col select-none" role="dialog" aria-label="Take a snap">
      <div className="absolute top-0 inset-x-0 z-10 pt-[max(0.75rem,env(safe-area-inset-top))] px-3 flex items-center justify-between text-white">
        <button
          type="button"
          onClick={() => {
            stopStream();
            onClose();
          }}
          className="w-10 h-10 rounded-full bg-black/40 backdrop-blur flex items-center justify-center active:scale-90"
          aria-label="Close camera"
          title="Close"
        >
          <X className="w-5 h-5" />
        </button>
        <span className="text-xs font-extrabold drop-shadow">{title}</span>
        <span className="w-10" />
      </div>

      <div className="relative flex-1 min-h-0 overflow-hidden">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`absolute inset-0 w-full h-full object-cover ${facing === 'user' ? '-scale-x-100' : ''} ${
            isReady ? 'opacity-100' : 'opacity-0'
          } transition-opacity`}
        />
        {!isReady && !error && (
          <div className="absolute inset-0 flex items-center justify-center text-white/70">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center">
            <p className="text-sm text-white/80 leading-relaxed">{error}</p>
            <button
              type="button"
              onClick={onPickFromGallery}
              className="h-11 px-5 rounded-full bg-[#00BA88] text-white text-sm font-extrabold flex items-center gap-2 active:scale-95"
            >
              <ImageIcon className="w-4 h-4" />
              Choose from gallery
            </button>
          </div>
        )}
        {flash && <div className="absolute inset-0 bg-white" />}
      </div>

      <div className="absolute bottom-0 inset-x-0 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 px-8 flex items-center justify-between bg-gradient-to-t from-black/60 to-transparent">
        <button
          type="button"
          onClick={onPickFromGallery}
          className="w-11 h-11 rounded-full bg-black/40 backdrop-blur text-white flex items-center justify-center active:scale-90"
          aria-label="Choose from gallery"
          title="Gallery"
        >
          <ImageIcon className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={takePhoto}
          disabled={!isReady || isCapturing}
          className="w-[74px] h-[74px] rounded-full border-[5px] border-white flex items-center justify-center active:scale-90 transition-transform disabled:opacity-40"
          aria-label="Take snap"
          title="Take snap"
        >
          <span className="w-[58px] h-[58px] rounded-full bg-white/90" />
        </button>
        <button
          type="button"
          onClick={flip}
          disabled={Boolean(error) && !isReady}
          className="w-11 h-11 rounded-full bg-black/40 backdrop-blur text-white flex items-center justify-center active:scale-90 disabled:opacity-40"
          aria-label="Flip camera"
          title="Flip camera"
        >
          <RefreshCw className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
