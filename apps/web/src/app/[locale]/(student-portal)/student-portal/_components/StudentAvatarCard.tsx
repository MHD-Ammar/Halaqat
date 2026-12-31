import { motion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import React from 'react';

import { useStudentTitle } from '@/hooks/use-student-title';

import { frameStyle as frameStyleOf } from './avatar-frames';

interface StudentAvatarCardProps {
  name: string;
  level: number;
  activeTitle: string | null;
  activeAvatarFrame: string | null;
}

export function StudentAvatarCard({ name, level, activeTitle, activeAvatarFrame }: StudentAvatarCardProps) {
  const t = useTranslations("StudentPortal");
  const titleLabel = useStudentTitle();
  const initials = name.charAt(0).toUpperCase();
  const frameStyle = frameStyleOf(activeAvatarFrame);
  // The key as it is drawn (an older value may have spaces around it)
  const frame = activeAvatarFrame?.trim();

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="bg-card rounded-xl border p-6 shadow-sm"
    >
      <div className="flex flex-col items-center space-y-4">
        {/* Avatar Circle */}
        <div className={`relative w-20 h-20 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-2xl font-bold ${frameStyle}`}>
          {frame === 'rainbow' && (
            <div className="w-full h-full rounded-full bg-card text-foreground flex items-center justify-center">
              {initials}
            </div>
          )}
          {frame !== 'rainbow' && initials}
        </div>

        {/* Name */}
        <h2 className="text-xl font-bold text-foreground text-center">
          {name}
        </h2>

        {/* Title Badge */}
        {activeTitle && (
          <div className="bg-accent text-accent-foreground px-3 py-1 rounded-full text-base font-medium flex items-center gap-1">
            <span>⭐</span>
            <span>{titleLabel(activeTitle)}</span>
          </div>
        )}

        {/* Level */}
        <p className="text-base text-muted-foreground">
          {t("levelLabel")} <span dir="ltr">{level}</span>
        </p>
      </div>
    </motion.div>
  );
}