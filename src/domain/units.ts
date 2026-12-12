import { round } from "./base";

/** The profile's unit choice. Everything is stored metric and converted at the edges. */
export type UnitSystem = "metric" | "imperial";

const LB_PER_KG = 2.2046226218;
const CM_PER_IN = 2.54;

export const kgToLb = (kg: number): number => kg * LB_PER_KG;
/** Stored at 0.01 kg so a value entered in pounds round-trips to the same pound value at 0.1 lb. */
export const lbToKg = (lb: number): number => round(lb / LB_PER_KG, 2);
export const cmToIn = (cm: number): number => cm / CM_PER_IN;
export const inToCm = (inches: number): number => round(inches * CM_PER_IN, 1);

export function displayWeight(kg: number, system: UnitSystem): { value: number; unit: "kg" | "lb" } {
  return system === "imperial" ? { value: round(kgToLb(kg), 1), unit: "lb" } : { value: round(kg, 1), unit: "kg" };
}

const M_PER_MI = 1609.344;

/** Distance in metres from km or miles, at 1 m precision. */
export const distanceToM = (value: number, system: UnitSystem): number => round(value * (system === "imperial" ? M_PER_MI : 1000), 0);
/** Distance in km or miles for display. */
export const mToDistance = (m: number, system: UnitSystem): number => round(m / (system === "imperial" ? M_PER_MI : 1000), 2);
/**
 * A stored weight as an edit form shows it: kg at the stored 0.01 precision, or lb at `lbDecimals`,
 * so opening and re-saving an entry doesn't change it.
 */
export const weightForInput = (kg: number, system: UnitSystem, lbDecimals = 1): number =>
  system === "imperial" ? round(kgToLb(kg), lbDecimals) : round(kg, 2);
/** Body or lifted weight from the user's unit to kg. */
export const weightToKg = (value: number, system: UnitSystem): number => (system === "imperial" ? lbToKg(value) : round(value, 2));
/** Height or waist from the user's unit to cm, at 0.1 cm. */
export const lengthToCm = (value: number, system: UnitSystem): number => (system === "imperial" ? inToCm(value) : round(value, 1));
/** Height or waist in cm or inches for display, at 0.1. */
export const displayLength = (cm: number, system: UnitSystem): number => round(system === "imperial" ? cmToIn(cm) : cm, 1);

/** Unit labels for each kind of quantity. */
export const unitLabels = (system: UnitSystem) =>
  system === "imperial" ? ({ weight: "lb", length: "in", distance: "mi" } as const) : ({ weight: "kg", length: "cm", distance: "km" } as const);
