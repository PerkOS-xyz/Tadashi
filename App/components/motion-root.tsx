"use client";
import { MotionConfig } from "motion/react";

/** Every Motion animation follows the visitor's "reduce motion" setting, including the ones that forget to ask. */
export function MotionRoot({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
