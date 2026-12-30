/** Pricing reports 0 for stale or thin tokens, so 0 means "no price" just like a missing or unparsable one */
export function hasDisplayablePrice(price: string | number | null | undefined): boolean {
  const value = Number(price);
  return price != null && price !== '' && Number.isFinite(value) && value > 0;
}
