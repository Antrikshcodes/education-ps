"use client";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
export function LocalTime({ value, dateOnly = false }: { value: string; dateOnly?: boolean }) {
  const client = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return (
    <time dateTime={value}>
      {new Intl.DateTimeFormat("en", {
        dateStyle: "medium",
        timeStyle: dateOnly ? undefined : "short",
        timeZone: client ? undefined : "UTC",
      }).format(new Date(value))}
      {!client && !dateOnly ? " UTC" : ""}
    </time>
  );
}
