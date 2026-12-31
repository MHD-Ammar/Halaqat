"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Star, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { CelebrationConfetti } from "@/components/celebration-confetti";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";


interface RecitationRewardModalProps {
  xpAwarded: number;
  quality: string;
  surahName?: string;
  isOpen: boolean;
  onClose: () => void;
}

export function RecitationRewardModal({ xpAwarded, quality, surahName, isOpen, onClose }: RecitationRewardModalProps) {
  const t = useTranslations("StudentPortal");
  const ta = useTranslations("StudentAction");
  
  const [mounted, setMounted] = useState(false);

  // Maps the RecitationQuality enum to translation keys
  const QUALITY_LABELS: Record<string, string> = {
    EXCELLENT: ta("excellent"),
    VERY_GOOD: ta("veryGood"),
    GOOD: ta("good"),
    ACCEPTABLE: ta("acceptable"),
    POOR: ta("poor"),
  };

  useEffect(() => setMounted(true), []);

  if (!mounted) return null;

  const qualityText = QUALITY_LABELS[quality] || t("awesome");

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md bg-transparent border-none shadow-none text-center flex flex-col items-center justify-center overflow-visible">
        {isOpen && <CelebrationConfetti />}
        <AnimatePresence>
          {isOpen && (
            <motion.div 
              initial={{ scale: 0.5, opacity: 0, y: 50 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.8, opacity: 0, y: -20 }}
              transition={{ type: "spring", damping: 15, stiffness: 200 }}
              className="relative z-10 w-full max-w-[320px]"
            >
              {/* Background glow overlay */}
              <div className="absolute inset-0 bg-primary/30 blur-[100px] rounded-full"></div>
              
              <div className="relative bg-card p-8 rounded-[2rem] border-2 border-primary/30 shadow-2xl flex flex-col items-center text-foreground">
                <Sparkles className="absolute top-6 end-6 h-6 w-6 text-primary" />
                <Sparkles className="absolute top-1/2 start-4 h-5 w-5 text-primary" />
                <Sparkles className="absolute bottom-16 end-5 h-4 w-4 text-success" />
                
                {/* Icon Container */}
                <motion.div 
                  initial={{ rotate: -90, scale: 0 }}
                  animate={{ rotate: 0, scale: 1 }}
                  transition={{ type: "spring", delay: 0.2 }}
                  className="flex h-24 w-24 items-center justify-center rounded-3xl bg-primary shadow-inner mb-6 ring-8 ring-primary/15"
                >
                  <Star className="h-12 w-12 text-primary-foreground fill-primary-foreground" />
                </motion.div>
                
                <DialogTitle className="text-3xl font-black mb-3 text-foreground">{t("recitationRecorded")}</DialogTitle>
                
                <DialogDescription className="text-muted-foreground mb-6 font-semibold leading-relaxed text-lg">
                  {t("recitationEvaluation", { surah: surahName || t("yourRecitation") })}<br/>
                  <span className="inline-block mt-2 px-4 py-1.5 bg-primary/10 text-foreground rounded-full font-bold border border-primary/30">&quot;{qualityText}&quot; 🌟</span>
                </DialogDescription>
                
                <div className="bg-primary rounded-2xl p-5 w-full mb-8 shadow-lg relative overflow-hidden">
                  <div className="relative text-5xl font-extrabold text-primary-foreground mb-1" dir="ltr">+{xpAwarded}</div>
                  <div className="relative text-base font-bold text-primary-foreground">{t("extraXp", { count: xpAwarded })}</div>
                </div>
                
                <Button 
                  size="lg" 
                  className="w-full rounded-2xl h-14 text-lg font-bold"
                  onClick={onClose}
                >
                  {t("rewardSeen")}
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}

