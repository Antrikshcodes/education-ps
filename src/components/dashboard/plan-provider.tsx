"use client";

import { createContext, useContext, useState } from "react";
import { sessions } from "@/lib/demo";

type PlanState = { completed: boolean[]; toggle: (index: number) => void };
const PlanContext = createContext<PlanState | null>(null);

// The workspace layout stays mounted across dashboard and planner navigation.
export function PlanProvider({ children }: { children: React.ReactNode }) {
  const [completed, setCompleted] = useState(() => sessions.map(({ done }) => done));
  function toggle(index: number) {
    setCompleted((current) => current.map((value, i) => (i === index ? !value : value)));
  }
  return <PlanContext.Provider value={{ completed, toggle }}>{children}</PlanContext.Provider>;
}

export function usePlan() {
  const plan = useContext(PlanContext);
  if (!plan) throw new Error("Study plan requires the workspace layout");
  return plan;
}
