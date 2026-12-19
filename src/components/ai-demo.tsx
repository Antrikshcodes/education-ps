"use client";

import { useState } from "react";

// Keep the acknowledgement local to the current workspace. Reading saved
// material and using manual tools never requires sending data to Google.
export function useAiDemo() {
  const [adultDemo, setAdultDemo] = useState(false);
  const confirmation = (
    <label className="flex cursor-pointer items-start gap-2 text-xs leading-5 font-normal text-muted-foreground sm:col-span-2">
      <input
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 accent-primary"
        checked={adultDemo}
        onChange={(event) => setAdultDemo(event.target.checked)}
      />
      <span>
        I’m 18 or older and will use only non-sensitive material. Google may use Gemini inputs and
        responses to improve its products.
      </span>
    </label>
  );
  return { adultDemo, confirmation };
}
