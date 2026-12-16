/**
 * Warm Pal / FX image assets so the first correct + Party Present do not hitch on decode.
 * Uses RN Image.prefetch only (no expo-asset dependency).
 */
import { Image } from 'react-native';
import {
  FX_LOTTIE,
  PAL_SQUAD_IMAGES,
  SQUAD,
  ZOOM_FACE,
  allSpriteFrameModules,
} from '../assets/rewards/cast';

let warmed = false;

function moduleIds(): number[] {
  const modules: number[] = [ZOOM_FACE, ...allSpriteFrameModules()];
  for (const id of SQUAD) {
    const poses = PAL_SQUAD_IMAGES[id];
    for (const key of Object.keys(poses) as (keyof typeof poses)[]) {
      const mod = poses[key];
      if (typeof mod === 'number') modules.push(mod);
    }
  }
  for (const key of Object.keys(FX_LOTTIE) as (keyof typeof FX_LOTTIE)[]) {
    const mod = FX_LOTTIE[key];
    if (typeof mod === 'number') modules.push(mod);
  }
  return modules;
}

export async function prefetchRewardAssets(): Promise<void> {
  if (warmed) return;
  warmed = true;
  try {
    await Promise.all(
      moduleIds().map(
        (m) =>
          new Promise<void>((resolve) => {
            const resolved = Image.resolveAssetSource(m);
            const uri = resolved?.uri;
            if (!uri) {
              resolve();
              return;
            }
            Image.prefetch(uri).then(() => resolve()).catch(() => resolve());
          })
      )
    );
  } catch {
    /* non-fatal — first play may hitch once */
  }
}
