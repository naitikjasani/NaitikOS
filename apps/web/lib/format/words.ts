/** `dinner` to `Dinner`, for a stored key shown as a choice. */
export function capitalise(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
