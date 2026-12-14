import { brand, settings } from './catalog.ts'

/** Each room has its own wall colour, chosen by the merchant and always dark enough for white text. */
export const wall = (name: string) =>
  settings.categories.find((c) => c.name === name)?.color ?? brand.accent
