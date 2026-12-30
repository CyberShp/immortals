export function getFarewellCompanions(story) {
  const list = [];
  if (story.cliffPavilion?.duelDone) {
    list.push({ id: 'rivalNpc', name: '陆沉舟', tag: '古亭剑友', portraitKey: 'rivalNpc' });
  }
  if (story.slope?.gathererSaved) {
    list.push({ id: 'gatherer', name: '采药人', tag: '山坡旧识', portraitKey: 'gatherer' });
  }
  if (story.gust?.noodle === 'saved' || story.sideQuests?.noodleDebt?.returned) {
    list.push({ id: 'noodle', name: '面摊摊主', tag: '长街故人', portraitKey: 'noodleVendor' });
  }
  if (story.gust?.herb === 'saved') {
    list.push({ id: 'herbalist', name: '药铺掌柜', tag: '长街故人', portraitKey: 'herbalist' });
  }
  if (story.sideQuests?.bambooSword?.comprehended || story.bamboo?.rogueStatus === 'cleared') {
    list.push({ id: 'woodScout', name: '巡林散修', tag: '竹林同道', portraitKey: 'woodScout' });
  }
  if (story.shrine?.waterCharmObtained) {
    list.push({ id: 'shrineGuard', name: '守祠老卒', tag: '旧祠长者', portraitKey: 'shrineGuard' });
  }
  if (story.sideQuests?.familyFarewell?.dinnerDone) {
    list.push({ id: 'steward', name: '老管家', tag: '家门送行', portraitKey: 'steward' });
  }
  return list;
}

export function shoreGuest(story) {
  const list = getFarewellCompanions(story);
  return (
    list.find((c) => c.id === 'noodle' && story.gust?.noodle === 'saved') ||
    list.find((c) => c.id === 'herbalist') ||
    list[0]
  );
}

// The scout sees off a player who rang the bells. His salute does not grant a
// second merchant gift or turn the pier conversation into a quest.
export function peopleOnQuay(story) {
  const list = getFarewellCompanions(story);
  if (story.gust?.gate === 'skill') {
    list.push({ id: 'pierScout', name: '前哨守卫', tag: '三铃送行', portraitKey: 'pierScout' });
  }
  return list;
}
