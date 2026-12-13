"use client";

import { fmt } from "../forms";
import { useCountUp } from "./use-count-up";

/** A number that counts up to its value. Screen readers get the final value only. */
export function CountUp({ value, digits = 0 }: { value: number; digits?: number }) {
  const shown = useCountUp(value);
  return (
    <>
      <span aria-hidden="true">{fmt(shown, digits)}</span>
      <span className="sr-only">{fmt(value, digits)}</span>
    </>
  );
}
