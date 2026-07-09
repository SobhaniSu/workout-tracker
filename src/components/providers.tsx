"use client";

import { MotionConfig } from "motion/react";

// App-wide client context. MotionConfig honors the OS "reduce motion"
// preference for every animation in the tree.
export function Providers({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
