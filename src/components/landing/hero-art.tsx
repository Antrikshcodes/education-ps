"use client";

import { motion, useReducedMotion } from "framer-motion";
import Image from "next/image";

export function HeroArt() {
  const reducedMotion = useReducedMotion();
  return (
    <motion.div
      initial={false}
      animate={reducedMotion ? { y: 0 } : { y: [8, 0] }}
      transition={{ duration: 0.7, ease: "easeOut" }}
      className="mx-auto w-full max-w-[35rem] lg:max-w-none"
    >
      <Image
        src="/study-desk.webp"
        alt=""
        width={1536}
        height={1024}
        preload
        sizes="(min-width: 1280px) 37rem, (min-width: 1024px) 45vw, (min-width: 640px) 35rem, 88vw"
        className="h-auto w-full mix-blend-multiply"
      />
    </motion.div>
  );
}
