/** Require a page-owned element and surface markup errors during development. */
export function element<T extends Element>(
  selector: string,
  type: abstract new (...args: never[]) => T,
): T {
  const match = document.querySelector(selector);
  if (!(match instanceof type)) throw new Error('Required page control is missing.');
  return match;
}
