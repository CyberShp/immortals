import type { Disciple } from '../sim/data';

export interface CliffScene {
  ready: Promise<boolean>;
  pause(): void;
  resume(): void;
  focusPlace(id: string): Promise<boolean>;
}

export function cliffScene(frame: HTMLIFrameElement): CliffScene | undefined {
  try {
    return (frame.contentWindow as (Window & { sectCliff?: CliffScene }) | null)
      ?.sectCliff;
  } catch {
    // A failed navigation must leave the management and save UI available.
    return undefined;
  }
}

const workPlaces: Record<string, readonly [string, string]> = {
  空地: ['morning', '问衡晨课坪'],
  山门: ['gate', '玉磬山门'],
  山门口: ['gate', '玉磬山门'],
  主殿: ['hall-south', '问衡堂'],
  静修室: ['teach', '共修崖台'],
  修炼台: ['teach', '共修崖台'],
  松下: ['pine', '栖松院'],
  居舍: ['dorm-entry', '修竹院'],
  药圃: ['herbs', '灵药圃'],
  炼丹房: ['medicine', '药庐'],
};

export function activityPlace(disciple: Disciple) {
  if (disciple.stage === '坐化' || disciple.remainingSeasons <= 0)
    return { message: '已入传承录' };
  if (disciple.state.awayUntil || disciple.state.location === '山外')
    return { message: '正在山外' };
  if (disciple.state.location === '采石点') return { message: '在采石点做工' };
  const place = workPlaces[disciple.state.location];
  return place
    ? { id: place[0], message: place[1] }
    : { message: disciple.state.location || '行迹待定' };
}
