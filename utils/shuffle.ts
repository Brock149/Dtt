/** Fisher-Yates shuffle — returns a new array, does not mutate input. */
export function shuffle<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export interface MessyOptions {
  enabled: boolean;
  slightTilt: boolean;
  sideways: boolean;
}

/**
 * Returns a random rotation based on which messy sub-options are on.
 * ~35% chance of staying normal so not every card is messy.
 */
export function getMessyRotation(options: MessyOptions): number {
  if (!options.enabled) return 0;
  if (!options.slightTilt && !options.sideways) return 0;
  if (Math.random() < 0.35) return 0;

  const pool: number[] = [];
  if (options.slightTilt) pool.push(10, -10, 15, -15, 20, -20, 25, -25);
  if (options.sideways) pool.push(90, -90);

  if (pool.length === 0) return 0;
  return pool[Math.floor(Math.random() * pool.length)];
}
