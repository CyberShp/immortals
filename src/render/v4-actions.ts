import files from './v4-action-files.json';
export const v4ActionEntries = files.map((file) => ({
  file,
  size: [64, 64],
  anchor: { x: 32, y: 58 },
}));
/** Arrival uses route time, so work never plays while feet are still travelling. */
export function v4ActionFrame(
  gender: string,
  moving: boolean,
  behavior: string,
  spot: string,
  location: string,
  cycles: number,
  elapsed: number,
  back = false,
) {
  const action = moving
    ? 'walk'
    : spot.startsWith('S_SWORD')
      ? 'sword'
      : behavior === '做工'
        ? location === '炼丹房'
          ? 'fan'
          : ['药圃', '药田'].includes(location)
            ? 'plant'
            : location === '采石点'
              ? 'mine'
              : 'stand'
        : behavior === '修炼'
          ? 'sit'
          : behavior === '社交'
            ? 'talk'
            : behavior === '休息' && spot === 'DORM_REST'
              ? 'enter'
              : 'stand';
  const view =
    action === 'enter' || (back && ['walk', 'stand', 'talk'].includes(action))
      ? 'back'
      : 'front';
  const prefix = `disciple-v4/${gender === '女' ? 'female' : 'male'}/${action}_${view}/`;
  const keys = files.filter((f) => f.startsWith(prefix));
  const slots =
    action === 'mine' ? [0, 0, 1, 1, 2, 2, 3, 0].map((i) => keys[i]) : keys;
  const fps =
    action === 'sit'
      ? 3
      : action === 'stand'
        ? 4
        : action === 'fan' || action === 'enter'
          ? 8
          : action === 'sword'
            ? 12
            : 6;
  const index =
    action === 'walk'
      ? Math.floor((((cycles % 1) + 1) % 1) * slots.length)
      : action === 'enter'
        ? Math.min(slots.length - 1, Math.floor((elapsed * fps) / 1000))
        : Math.floor((elapsed * fps) / 1000) % slots.length;
  return {
    action,
    file: slots[index],
    alpha:
      action === 'enter'
        ? Math.max(0, 1 - Math.max(0, elapsed - 500) / 800)
        : 1,
  };
}
