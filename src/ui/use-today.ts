"use client";

import { useEffect, useState } from "react";
import { toLocalDate } from "@/domain/time";

export const deviceTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Today on this device, `YYYY-MM-DD`. Null during server render so the date always comes from the device clock. */
export function useToday(): string | null {
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(toLocalDate(new Date(), deviceTimeZone())), []);
  return today;
}
