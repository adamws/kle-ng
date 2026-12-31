/** "81.15 × 45.05 mm", with the thickness as a third size. */
export function formatPlateSize(...sizes: number[]): string {
  return `${sizes.map((size) => Number(size.toFixed(2))).join(' × ')} mm`
}
