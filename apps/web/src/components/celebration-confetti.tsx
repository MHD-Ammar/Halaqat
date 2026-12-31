"use client";

import { useEffect, useState } from "react";
import Confetti from "react-confetti";
import { createPortal } from "react-dom";

import { themeColors } from "@/lib/theme-colors";

/** The confetti in the theme's colours */
// (three different colours: success and primary are the same green)
const CONFETTI_TOKENS = ["attention", "primary", "info"] as const;

/**
 * Confetti over the whole screen for a celebration window, falling once (no
 * loop). It is portaled to <body>: inside a dialog's centring transform the
 * pieces would fall from the middle of the screen, and it never takes the
 * window's taps.
 */
export function CelebrationConfetti({ pieces = 200 }: { pieces?: number }) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    const measure = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  if (!size) return null;
  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[100]">
      <Confetti
        width={size.width}
        height={size.height}
        recycle={false}
        numberOfPieces={pieces}
        gravity={0.12}
        colors={themeColors(CONFETTI_TOKENS)}
      />
    </div>,
    document.body,
  );
}
