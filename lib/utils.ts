import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Capitalize the first letter of every whitespace-separated word, leaving the
 * rest of each word untouched (so intentional mid-word caps like "McDonald"
 * survive). e.g. "john cena" → "John Cena". Length-preserving, so it's safe to
 * run on every keystroke of a controlled input without disturbing the caret.
 */
export function capitalizeWords(value: string): string {
  return value.replace(/(^|\s)(\p{L})/gu, (_, sep, char) => sep + char.toUpperCase())
}
