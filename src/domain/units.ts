import { round } from "./base";

const LB_PER_KG = 2.2046226218;
const CM_PER_IN = 2.54;

export const kgToLb = (kg: number): number => kg * LB_PER_KG;
/** Stored at 0.01 kg so a value entered in pounds round-trips to the same pound value at 0.1 lb. */
export const lbToKg = (lb: number): number => round(lb / LB_PER_KG, 2);
export const cmToIn = (cm: number): number => cm / CM_PER_IN;
export const inToCm = (inches: number): number => round(inches * CM_PER_IN, 1);

export function displayWeight(kg: number, system: "metric" | "imperial"): { value: number; unit: "kg" | "lb" } {
  return system === "imperial" ? { value: round(kgToLb(kg), 1), unit: "lb" } : { value: round(kg, 1), unit: "kg" };
}

const M_PER_MI = 1609.344;

/** Distance in metres from km or miles, at 1 m precision. */
export const distanceToM = (value: number, system: "metric" | "imperial"): number => round(value * (system === "imperial" ? M_PER_MI : 1000), 0);
/** Distance in km or miles for display. */
export const mToDistance = (m: number, system: "metric" | "imperial"): number => round(m / (system === "imperial" ? M_PER_MI : 1000), 2);
/** Body or lifted weight from the user's unit to kg. */
export const weightToKg = (value: number, system: "metric" | "imperial"): number => (system === "imperial" ? lbToKg(value) : round(value, 2));
