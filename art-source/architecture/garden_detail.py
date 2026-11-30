"""Small, independently placeable additions to the concept-matched herb garden.

All measurements use the existing surveyed bed centres. Details stay within
those planting footprints; the worker aisles and the southern gate remain clear.
No texture or sculpture master is changed. The pale capstones separate the beds
at the default map camera instead of relying on more dense foliage.
"""
from math import cos, sin, radians

# u, v, yaw: the post-court_details locations, in the original order of beds.
BEDS = (
    (33.55, 3.33, 90), (36.73, 3.33, 0),
    (33.60, 4.70, 90), (34.51, 4.70, 90),
    (36.33, 5.22, 90), (35.54, 4.69, 90),
)


def design(s):
    def part(key, label, shape, size, color, **options):
        return s.part('garden-detail-' + key, label, shape, size, color, **options)

    def group(key, label, children):
        return s.group('garden-detail-' + key, label, children)

    def ref(key, x=0, y=0, z=0, rotation=(0, 0, 0), scale=(1, 1, 1)):
        return (key, x, y, z, *rotation, *scale)

    # Existing bed outer dimensions are 1.29 x .60-.66. The thin caps sit
    # dress the original .15-.17-high curb, not the enlarged previous revision.
    def cap(key, length, base, highlights):
        outline = [(-.5, -.5), (.40, -.5), (.5, -.32), (.5, .34),
                   (.39, .5), (-.41, .5), (-.5, .28), (-.5, -.32)]
        rings = [[(x * length * f, y + (.002 if i % 3 == 1 else 0), z * .060 * f)
                  for i, (x, z) in enumerate(outline)]
                 for f, y in ((.97, 0), (1, .014), (.94, .039))]
        return part(key, '药畦·微崩口青白石压顶', 'sections',
                    (length, .041, .060), base, rings=rings,
                    swatches=[base, highlights, '#838d7d', base])

    stone = cap('coping-cool', .207, '#929c8a', '#abaf99')
    warmstone = cap('coping-warm', .207, '#a0a38c', '#b2b19b')
    endstone = cap('coping-end', .185, '#939e8d', '#afb49d')
    shadow = part('coping-underband', '药畦·压顶阴线', 'box',
                  (1, .025, .052), '#767e68')
    # Irregular, shallow patches follow the top edge instead of becoming
    # floating green beads. Very few patches leave the stone's silhouette clear.
    moss = part('joint-moss', '药畦·细缝苔痕', 'prism', (.078, .009, .041), '#71805a',
                points=[(-.5, -.2), (-.3, -.5), (.03, -.38), (.35, -.47),
                        (.5, .04), (.25, .44), (-.15, .5), (-.4, .22)])
    bed_edges = []
    for side in (-1, 1):
        bed_edges.append(ref(shadow, 0, .119, side * .305, scale=(1.29, 1, 1)))
        bed_edges.append(ref(shadow, side * .617, .119, 0,
                             rotation=(0, 90, 0), scale=(.56, 1, 1)))
        for i in range(6):
            bed_edges.append(ref(warmstone if (i+side) % 4 == 0 else stone,
                                 (i-2.5)*.212, .139, side*.305,
                                 rotation=(0, (i % 3 - 1)*1.1, 0)))
        for i in range(3):
            bed_edges.append(ref(endstone, side*.617, .139, (i-1)*.188,
                                 rotation=(0, 90, 0)))
    for x, z, angle in ((-.39, .306, -13), (.22, -.306, 17), (.617, .13, 87)):
        bed_edges.append(ref(moss, x, .178, z, rotation=(0, angle, 0)))
    curb = group('segmented-curb', '药畦·分缝压顶与薄苔', bed_edges)

    # Low wood labels carry a geometric leaf emblem, not unreadable pseudo text.
    # They are inset in the earth near the end of each bed, never in the aisle.
    label_stake = part('marker-stake', '药畦·小木牌立脚', 'box',
                       (.018, .25, .025), '#695640')
    label_board = part('marker-board', '药畦·木牌面', 'box',
                       (.145, .098, .018), '#a18b62')
    label_inset = part('marker-inset', '药畦·墨绿牌心', 'box',
                       (.119, .070, .005), '#556b50')
    midrib = part('marker-vein', '药畦·叶形识别纹', 'box',
                  (.004, .041, .003), '#c2bd94')
    leafmark = part('marker-leaf', '药畦·叶片识别纹', 'prism',
                   (.020, .003, .032), '#bbb78b',
                   points=[(0,-.5),(.5,-.10),(.35,.28),(0,.5),(-.35,.28),(-.5,-.10)])
    marker = group('bed-marker', '药畦·低矮草木识别牌', [
        ref(label_stake), ref(label_board, y=.184),
        ref(label_inset, y=.198, z=.011), ref(midrib, y=.211, z=.015),
        ref(leafmark, -.014, .223, .017, rotation=(90, 0, -24)),
        ref(leafmark, .014, .236, .017, rotation=(90, 0, 24)),
    ])
    # Two unobtrusive bamboo supports distinguish taller medicinal stems.
    cane = part('support-cane', '药畦·细竹扶架', 'cylinder',
                (.018, .64, .018), '#8f9267', segments=6)
    crossbar = part('support-crossbar', '药畦·扶架横竹', 'box',
                    (.018, .018, .43), '#a8a16f')
    tie = part('support-tie', '药畦·扶架麻绳结', 'ring',
               (.030, .022, .030), '#746e4a', inner=.63, segments=6)
    support = group('bamboo-support', '药畦·双竹低扶架', [
        ref(cane, z=-.19), ref(cane, z=.19),
        ref(crossbar, y=.48), ref(crossbar, y=.61),
        ref(tie, y=.48, z=-.19), ref(tie, y=.48, z=.19),
    ])
    for i, (u, v, yaw) in enumerate(BEDS):
        # Grouping each bed's details keeps its depth anchored to the existing
        # bed rather than to the whole nursery or a terrain-only overlay.
        members = [ref(curb), ref(marker, -.48, .14, -.15,
                                   rotation=(0, 8 if i % 2 else -8, 0))]
        if i in (1, 4):
            members.append(ref(support, .47, .14))
        key = group('bed-' + str(i+1), '药畦 ' + str(i+1) + ' · 石边与草木牌', members)
        s.place(key, u, v, yaw=yaw)

    # One shallow sorting tray sits in the rear service pocket next to the
    # existing jars. Its restrained scale avoids adding another large vessel.
    tray = part('sorting-tray', '药圃·浅竹筛', 'lathe', (.30, .072, .30), '#a48b61',
                profile=[(.39,0),(.45,.12),(.5,.84),(.49,1),(.43,1),(.42,.30),(.15,.20)],
                segments=16)
    slat = part('tray-weave', '药圃·筛底竹篾', 'box', (.22,.007,.012), '#b7a577')
    herb_blade = part('dry-leaf', '药圃·摊晾药叶', 'sections', (.027,.015,.073), '#88905c',
                      rings=[[(0,0,-.035),(.012,.003,-.015),(0,.012,.035),(-.012,.003,-.015)],
                             [(0,.002,-.033),(.011,.005,-.015),(0,.015,.034),(-.011,.005,-.015)]],
                      swatches=['#8f9664','#6e7e51','#a1a06d'])
    tray_parts = [ref(tray)]
    for j in range(5):
        tray_parts.extend([ref(slat, y=.020, z=(j-2)*.037),
                           ref(slat, x=(j-2)*.037, y=.024, rotation=(0,90,0))])
    for j in range(11):
        a = radians(j*137.5)
        r = .031+.017*(j%4)
        tray_parts.append(ref(herb_blade, r*cos(a), .032, r*sin(a),
                              rotation=(0,j*53,0)))
    work = group('herb-sorting', '药圃·后墙小竹筛', tray_parts)
    s.place(work, 33.12, 2.94, yaw=-17)
