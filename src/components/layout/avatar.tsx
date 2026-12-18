import Image from "next/image";
import { student } from "@/lib/demo";

export function Avatar() {
  return (
    <Image
      src={student.avatar}
      unoptimized
      width={36}
      height={36}
      className="size-9 shrink-0 rounded-full object-cover ring-1 ring-black/5"
      alt=""
    />
  );
}
