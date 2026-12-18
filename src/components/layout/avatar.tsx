"use client";

import Image from "next/image";
import { useState } from "react";

export function Avatar({ name, avatarUrl }: { name: string; avatarUrl?: string }) {
  const [failed, setFailed] = useState<string>();
  if (avatarUrl && failed !== avatarUrl) {
    return (
      <Image
        src={avatarUrl}
        unoptimized
        referrerPolicy="no-referrer"
        width={36}
        height={36}
        className="size-9 shrink-0 rounded-full object-cover ring-1 ring-black/5"
        alt=""
        onError={() => setFailed(avatarUrl)}
      />
    );
  }
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("");
  return (
    <span
      aria-hidden="true"
      className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-accent text-xs font-semibold text-accent-foreground ring-1 ring-black/5"
    >
      {initials.toUpperCase()}
    </span>
  );
}
