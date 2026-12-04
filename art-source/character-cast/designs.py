"""Individual tailoring cards for the cast. Swatches run outer silk, lining, lapel, metal/thread."""
from dataclasses import dataclass


@dataclass(frozen=True)
class Design:
    name: str
    sex: str
    cut: str
    hair: str
    token: str
    silk: str
    lining: str
    trim: str
    gold: str
    build: float = 1.0
    face: float = 1.0
    skin: str = 'dbaf8f'
    haircolor: str = '332b2b'


def design(name, sex, cut, hair, token, colors, *shape):
    return Design(name, sex, cut, hair, token, *colors.split(), *shape)


CAST = {
    'master': design('掌门', 'm', 'ceremonial', 'lotus-crown', 'seal', 'd9d5c5 465e58 65796d b29960', 1.06, .98, 'dbb498', '322f30'),
    'd0': design('陆青崖', 'm', 'swordsman', 'high-tail', 'sword', '34333c 35343b 884c40 a48965', 1.02, .93),
    'd1': design('沈墨', 'm', 'traveller', 'straw', 'book', '74756b 384b4c 7c7868 b59e72', .97, 1.02, 'cc9c78'),
    'd2': design('白芷', 'f', 'mist-silk', 'silver-chignon', 'silver-pin', '92b5af e4e3d6 a2b8ac b6b9af', .93, .91, 'efd1b6'),
    'd3': design('苏小禾', 'f', 'spring-cross', 'single-plait', 'sprout', '91ad81 e8d8ba a8b19a b9a57a', .88, 1.01, 'e7bc9a'),
    'd4': design('钱多多', 'm', 'merchant', 'round-bun', 'fan', '695b4b 495156 8c7861 b59e7a', 1.25, 1.21, 'e2b493'),
    'd5': design('林守拙', 'm', 'mantle', 'elder', 'beads', 'c0baa7 66665e 898575 948068', .96, .98, 'cda682', 'd8d5c2'),
    'tao-siniang': design('陶四娘', 'f', 'boat-coat', 'kerchief', 'oar', '34586d 60473e a76051 bdac7c', 1.08, 1.08, 'bf9272', '7e7970'),
    'pei-wenzhou': design('裴问舟', 'm', 'traveller', 'bamboo-pin', 'scrolls', 'a19679 526a6a 62534b ccac73', .99, .94, 'cfa78c'),
    'yan-jibai': design('严寄白', 'm', 'official', 'law-crown', 'tablet', '523f51 302f3d bab5a4 b89357', 1.13, 1.03, 'c29f86', '86817a'),
    'healer': design('山下医者', 'f', 'apron', 'low-coil', 'medicine', 'aaad92 496156 5e7371 d1bd8c', .97, 1.02, 'cca88d', '66605a'),
    'shipwright': design('船坊师弟', 'm', 'short-jacket', 'headband', 'adze', '8a6b51 405b62 546b72 c5a888', 1.18, 1.05, 'bd8767'),
    'herb-tutor': design('分院药圃师弟', 'm', 'split-coat', 'braid', 'seed-case', '708355 5f5247 d1c599 b2a66e', .95, .98, 'd0a781'),
}
# Both castings retain the role’s robes and prop. Each fitting gives the body scale,
# jaw width relative to eye spacing, and the cheek pigment from its portrait.
RECRUITS = [
    ('云知秋', 'mantle', 'bamboo-pin', 'silver-leaf', '95958a 49596a 665a65 ceb180',
     (1.02, 0.96, 'c59a85'), (0.93, 0.98, 'd0b8ac')),
    ('叶听雨', 'water-silk', 'low-coil', 'umbrella', '447877 344f55 adc1a6 d7ba8e',
     (0.97, 0.99, 'c8a18d'), (1.01, 0.99, 'daad97')),
    ('顾长风', 'swordsman', 'high-tail', 'spear-case', '6c798e 3d4855 745047 c5aa79',
     (1.11, 1.02, 'ce9b7d'), (1.04, 1.01, 'e69a76')),
    ('宁小满', 'apron', 'round-bun', 'grain', 'b19a5c 5c6854 8c634b d8c398',
     (0.96, 1.05, 'c7947a'), (0.93, 1.07, 'eac0ab')),
    ('楚望舒', 'ceremonial', 'moon-pin', 'moon', '87839c 514f67 c9c6b4 b2aa7d',
     (0.98, 0.99, 'c8ada4'), (1.05, 1.07, 'ddb59e')),
    ('柳归舟', 'boat-coat', 'kerchief', 'rope', '527f80 49555c b28f68 bdbb9a',
     (1.03, 1.0, 'c1845c'), (1.08, 1.0, 'c79474')),
    ('温如玉', 'merchant', 'bamboo-pin', 'jade', '9dac96 626b68 627986 bba16e',
     (1.1, 1.1, 'dcaf96'), (0.97, 1.03, 'e3bfb4')),
    ('陆小川', 'short-jacket', 'headband', 'creel', '637d97 514c48 917157 d6c7a1',
     (1.08, 1.07, 'c08b6a'), (0.95, 1.0, 'e4af9b')),
    ('江晚晴', 'water-silk', 'flower', 'long-sash', '938292 4d5b70 ccad9e bcb78f',
     (1.0, 1.02, 'deb49f'), (0.94, 0.98, 'd6b4ab')),
    ('秦九歌', 'traveller', 'high-tail', 'flute', '7e554e 56494f bf9c79 c8b899',
     (1.06, 1.07, 'c29479'), (1.03, 1.0, 'dda386')),
    ('许清禾', 'work-coat', 'ribbon-bun', 'seed-case', '879673 4b5f54 c0ad79 d5c69c',
     (0.95, 1.04, 'ce9e80'), (0.91, 0.99, 'e7c3b8')),
    ('方寸心', 'official', 'folded-hat', 'compass', '626879 4b4953 997c67 c0ab82',
     (1.08, 1.0, 'd0a58c'), (0.97, 1.0, 'd3b3a8')),
]
for i, (name, cut, hair, token, colors, male, female) in enumerate(RECRUITS):
    for sex, fitting in (('m', male), ('f', female)):
        CAST[f'recruit-{i}-{sex}'] = design(name, sex, cut, hair, token, colors, *fitting)

# A passing disciple is picked from these silhouettes by the saved cast seed.
# Female and male counterparts carry different equipment and cuts.
CROWD = {
    'm': [
        ('脚夫', 'short-jacket', 'headband', 'rope', '86715c 53646b b1a384 c1a774'),
        ('行商', 'merchant', 'folded-hat', 'book', '676678 574b44 b69872 c8ae82'),
        ('云游客', 'traveller', 'straw', 'gourd', '988a69 596a5d 746954 c5ac75'),
        ('晨课弟子', 'swordsman', 'high-tail', 'sword', '697f89 405363 929e8c bcaa83'),
        ('抄经人', 'split-coat', 'bamboo-pin', 'brush', '778379 444e60 a5967e c8b496'),
        ('归山老客', 'mantle', 'elder', 'staff', '857d70 52595e aaa68c c8ae85'),
    ],
    'f': [
        ('采茶人', 'apron', 'kerchief', 'creel', '8a9774 535d58 b1a585 d0b889'),
        ('行香客', 'water-silk', 'low-coil', 'moon', '898398 5e5c70 b4ac96 c8b29a'),
        ('晨课弟子', 'swordsman', 'ribbon-bun', 'sword', '778e9b 4f616c 95847b c9bfa0'),
        ('卖花人', 'work-coat', 'flower', 'herbs', '97796d 666953 b29377 d7bf9a'),
        ('旅人', 'traveller', 'straw', 'scrolls', '81887b 5c5966 ae977d c1b288'),
        ('船娘', 'boat-coat', 'headband', 'rope', '647d88 4a5c60 a88571 c3bba3'),
    ]}
for sex, designs in CROWD.items():
    for i, (name, cut, hair, token, colors) in enumerate(designs):
        haircolor = 'b1aca2' if hair == 'elder' else '3a3433'
        CAST[f'passer-{sex}{i}'] = design(name, sex, cut, hair, token, colors,
                                          (1.13, 1.04, .93, 1.01, .97, .94)[
                                              i], (1.05, 1.09, .98, .94, .99, 1.04)[i],
                                          ('c79e81', 'dfb99d', 'c9a483', 'd8ad90', 'd2ac8e', 'bd997c')[i], haircolor)
CAST['instructor'] = design(
    '晨课教习',
    'm',
    'swordsman',
    'headband',
    'spear-case',
    '715c51 394852 d9c6a1 a98252',
    1.16,
    1.04,
    'bd926e',
    '504641')
