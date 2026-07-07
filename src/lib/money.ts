import { z } from "zod";

export function decimalToCents(input: string | number): number {
  const value = String(input)
    .trim()
    .replace(/[^\d.]/g, "");
  const match = /^(\d+)(?:\.(\d{0,2}))?$/.exec(value);
  if (!match) throw new Error(`Invalid money value: ${input}`);
  const [, dollars, cents = ""] = match;
  return Number(dollars) * 100 + Number(cents.padEnd(2, "0"));
}

export function centsToDecimal(cents: number): string {
  if (!Number.isInteger(cents) || cents < 0)
    throw new Error("Money cents must be a non-negative integer.");
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

export function multiplyMoney(
  decimal: string,
  multiplier: string | number,
): string {
  const factor = z.coerce.number().positive().parse(multiplier);
  return centsToDecimal(Math.round(decimalToCents(decimal) * factor));
}

export function addMoney(decimal: string, amount: string | number): string {
  return centsToDecimal(decimalToCents(decimal) + decimalToCents(amount));
}

export function roundTo99(decimal: string): string {
  const cents = decimalToCents(decimal);
  if (cents <= 99) return "0.99";
  const dollars = Math.floor(cents / 100);
  const candidate = dollars * 100 + 99;
  return centsToDecimal(
    candidate >= cents ? candidate : (dollars + 1) * 100 + 99,
  );
}

export function shopifyCentsOrDecimalToDecimal(
  input: string | number | null | undefined,
): string | undefined {
  if (input === null || input === undefined || input === "") return undefined;
  if (typeof input === "number" && Number.isInteger(input))
    return centsToDecimal(input);
  const text = String(input).trim();
  if (/^\d+$/.test(text) && Number(text) > 999)
    return centsToDecimal(Number(text));
  return centsToDecimal(decimalToCents(text));
}
