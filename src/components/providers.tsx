"use client";

import { MotionConfig } from "motion/react";
import { QUICK } from "@/lib/motion";

// App-wide client context. MotionConfig honors the OS "reduce motion"
// preference for every animation in the tree, and makes a short ease-out
// tween the default: anything without its own transition never springs.
export function Providers({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user" transition={QUICK}>{children}</MotionConfig>;
}
