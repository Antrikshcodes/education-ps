import Image from "next/image";
import Link from "next/link";
import mark from "@/app/icon.svg";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/"
      aria-label="Learnova home"
      className="inline-flex w-fit items-center gap-1.5 text-xl min-[380px]:gap-2 min-[380px]:text-[23px] font-bold tracking-[-0.055em]"
    >
      <Image
        src={mark}
        unoptimized
        alt=""
        className="size-7 min-[380px]:size-[35px]"
        width={35}
        height={35}
      />
      <span className={compact ? "md:sr-only lg:not-sr-only" : undefined}>Learnova</span>
    </Link>
  );
}
