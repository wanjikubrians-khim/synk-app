'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Compass,
  MapPin,
  MessageCircle,
  PiggyBank,
  ShoppingBag,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import type { MobileTab } from './BottomTabBar';
import { APP_GUIDE_STEPS, type AppGuideIconKey } from '@/lib/app-guide';

interface AppGuideModalProps {
  onComplete: () => void;
  onPreviewTab?: (tab: MobileTab) => void;
  isFirstTime?: boolean;
}

function StepIcon({ iconKey, className }: { iconKey: AppGuideIconKey; className?: string }) {
  switch (iconKey) {
    case 'spaces':
      return <Users className={className} />;
    case 'dates':
      return <Calendar className={className} />;
    case 'restock':
      return <ShoppingBag className={className} />;
    case 'meals':
      return <Utensils className={className} />;
    case 'goals':
      return <PiggyBank className={className} />;
    case 'chat':
      return <MessageCircle className={className} />;
  }
}

export function AppGuideModal({
  onComplete,
  onPreviewTab,
  isFirstTime = false,
}: AppGuideModalProps) {
  const [stepIndex, setStepIndex] = useState(0);

  const totalSteps = APP_GUIDE_STEPS.length;
  const step = APP_GUIDE_STEPS[stepIndex] || APP_GUIDE_STEPS[0];
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === totalSteps - 1;

  // Gently preview the matching tab behind the backdrop as the user steps through
  useEffect(() => {
    onPreviewTab?.(step.previewTab);
  }, [step.previewTab, onPreviewTab]);

  // Keyboard shortcuts for desktop users
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onComplete();
      } else if (e.key === 'ArrowRight') {
        if (stepIndex < totalSteps - 1) {
          setStepIndex((i) => Math.min(totalSteps - 1, i + 1));
        } else {
          onComplete();
        }
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [stepIndex, totalSteps, onComplete]);

  const handleNext = () => {
    if (isLastStep) {
      onComplete();
      return;
    }
    setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
  };

  const handleBack = () => {
    setStepIndex((prev) => Math.max(0, prev - 1));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="synk-app-guide-title"
      className="fixed inset-0 z-[85] bg-black/50 backdrop-blur-[3px] flex flex-col justify-end sm:justify-center p-3 sm:p-4 pb-4 sm:pb-6 overflow-y-auto"
    >
      <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl border border-black/[0.04] max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0 space-y-5">
        {/* Top Bar: Guide badge, step counter, and Skip/Close */}
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F4F6F8] text-[11px] font-extrabold text-[#111315]">
            <Compass className="w-3.5 h-3.5 text-[#00BA88] stroke-[2.3]" />
            <span>Quick Tour</span>
            <span className="text-[#8E95A0] font-bold">
              {stepIndex + 1} / {totalSteps}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {!isLastStep && (
              <button
                type="button"
                onClick={onComplete}
                className="px-2.5 py-1 rounded-full text-xs font-bold text-[#7E8695] hover:text-[#111315] hover:bg-[#F4F6F8] transition-colors"
              >
                Skip
              </button>
            )}
            <button
              type="button"
              onClick={onComplete}
              aria-label="Close app guide"
              className="p-1.5 rounded-full text-[#A3AAB8] hover:text-[#111315] hover:bg-[#F4F6F8] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Step Progress Bar */}
        <div className="grid grid-cols-6 gap-1.5" aria-label="Tour progress">
          {APP_GUIDE_STEPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStepIndex(idx)}
              aria-label={`Go to step ${idx + 1}: ${s.title}`}
              className={`h-1.5 rounded-full transition-all ${
                idx === stepIndex
                  ? 'bg-[#00BA88]'
                  : idx < stepIndex
                    ? 'bg-[#00BA88]/40'
                    : 'bg-[#EAECEF] hover:bg-[#D6DBE3]'
              }`}
            />
          ))}
        </div>

        {/* Active Step Content */}
        <div className="space-y-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-12 h-12 rounded-2xl ${step.accentBg} ${step.accentText} flex items-center justify-center shrink-0 shadow-sm`}
            >
              <StepIcon iconKey={step.icon} className="w-6 h-6 stroke-[2.2]" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-1 text-[10px] font-bold text-[#7E8695] uppercase tracking-wider">
                <MapPin className="w-3 h-3 text-[#00BA88] shrink-0" />
                <span>{step.locationLabel}</span>
              </div>
              <h2
                id="synk-app-guide-title"
                className="text-lg font-extrabold text-[#111315] tracking-tight leading-snug mt-0.5"
              >
                {step.title}
              </h2>
            </div>
          </div>

          <p className="text-xs sm:text-[13px] text-[#555A64] leading-relaxed font-medium">
            {step.summary}
          </p>

          {/* Key Features Card */}
          <div className="rounded-[24px] bg-[#F9FAFB] border border-[#EAECEF] p-4 space-y-2.5">
            {step.highlights.map((item, idx) => (
              <div key={idx} className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#E6F8F3] text-[#00BA88] flex items-center justify-center shrink-0 mt-0.5">
                  <Check className="w-3 h-3 stroke-[3]" />
                </span>
                <p className="text-xs text-[#111315] leading-relaxed font-medium">
                  {item}
                </p>
              </div>
            ))}
          </div>

          {isLastStep && (
            <p className="text-[11px] text-[#7E8695] text-center leading-relaxed px-2">
              {isFirstTime
                ? 'This tour only shows once. You can reopen it anytime from Profile & Settings.'
                : 'You can open this guide anytime from Profile & Settings.'}
            </p>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex items-center justify-between gap-2.5 pt-1">
          {isFirstStep ? (
            <button
              type="button"
              onClick={onComplete}
              className="px-4 py-3 rounded-full bg-[#F4F6F8] text-[#555A64] hover:text-[#111315] text-xs font-bold active:scale-95 transition-transform"
            >
              Skip Tour
            </button>
          ) : (
            <button
              type="button"
              onClick={handleBack}
              className="px-4 py-3 rounded-full bg-[#F4F6F8] text-[#111315] text-xs font-bold inline-flex items-center gap-1.5 active:scale-95 transition-transform"
            >
              <ArrowLeft className="w-3.5 h-3.5 stroke-[2.4]" />
              <span>Back</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleNext}
            className="flex-1 py-3 px-5 rounded-full bg-[#181A1D] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-lg active:scale-98 transition-transform"
          >
            <span>{isLastStep ? 'Get Started' : 'Next'}</span>
            {isLastStep ? (
              <Check className="w-3.5 h-3.5 stroke-[2.8] text-[#00BA88]" />
            ) : (
              <ArrowRight className="w-3.5 h-3.5 stroke-[2.4]" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
