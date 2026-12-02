// Ground positions are thousandths of the painted exterior's width and height.
// Each centerline follows the masonry or timber between its visible railings.
const nodes = {
  gate: [468, 960], gateMouth: [468, 918], gateRoof: [469, 858],
  gateBack: [471, 820], stairStart: [482, 793], lowerTurn: [486, 769],
  lowerBend: [475, 748], lowerWest: [449, 727], westElbow: [445, 708],
  stairWest: [452, 684], middleRise: [474, 670], stairCross: [507, 660],
  eastElbow: [526, 648], eastBend: [530, 630], upperTurn: [522, 609],
  upperBend: [503, 587], upperSteps: [494, 569], courtLanding: [492, 555],
  mapleEast: [531, 551], openCourt: [570, 530], eastCourt: [632, 514],
  fork: [685, 513], hallFoot: [680, 483], hallRise: [684, 449],
  hallBend: [679, 412], hallTurn: [666, 383], hallLanding: [642, 364],
  hallBase: [617.4, 357.3], hallDoor: [615.3, 322.3],
  bridgeWest: [752, 512], bridgeMiddle: [789, 512], bambooBank: [810.8, 513.8],
  bambooYard: [835.6, 517.5], bambooDoor: [850.1, 477.9],
  mapleNorthWest: [454, 492], northCourt: [503, 470], mapleNorthEast: [565, 474],
  mapleEastAisle: [593, 489], mapleWest: [462, 545], westCourt: [431.6, 517.5], diningYard: [441, 481],
  diningDoor: [438.5, 447.5], westArch: [392, 494], westBridgeTop: [361, 489],
  westBridgeBend: [324, 497], westBridgeStairs: [291, 516], westBridgeFoot: [264, 550],
  wash: [244, 565], pondSouth: [232, 552], pondBend: [237, 526],
  pondEast: [236, 505], pondNorthBend: [222, 491], pondNorth: [189, 473],
  pondCrest: [164, 469], pondPavilion: [122.9, 488],
  officeApproach: [384, 934], officeCourt: [310.1, 933.7], office: [272.1, 907],
  drillApproach: [539, 934], drillAlley: [625, 927], drillFoot: [650, 908],
  drillTurn: [654, 877], drillUpper: [677, 852], drillCourt: [723.8, 828.7],
  gateApronWest: [435, 980], gateApronEast: [498, 980],
  walkBase: [729, 511], walkLower: [730, 468], walkFoot: [726, 423],
  walkBend: [716, 393], walkBendIn: [713, 371], walkTurn: [719, 350], walkRise: [745, 333],
  walkElbow: [757, 318], walkClimb: [760, 294], walkSwitch: [781, 280],
  walkFlat: [812, 279], walkEast: [846, 280], walkEastBend: [863, 269],
  walkTurnUp: [870, 248], walkFold: [860, 235], walkHead: [843, 222],
  walkUpperBend: [838, 205], walkUpper: [845, 190], walkRidge: [872, 179],
  walkNeck: [897, 169], walkTop: [901.9, 152.9], teach: [895, 137.2],

  fallsSlopeEnd: [269.3, 257.8],
  fallsBridgeBend: [250.7, 249.5],
  northLowTurn: [302.5, 234.8],
  bambooForecourt: [846.7, 497.2],
  teachEntry: [899.2, 149.2],
  teachLeftGap: [896.4, 143.6],
  teachLeftPass: [895, 125.2],
  teachRightGap: [920.6, 142.7],
  teachRightPass: [919.2, 129.8],
  teachFrontRight: [915.7, 151],
  teachFrontCenter: [905.4, 151.9],
  teachBackPass: [913, 120.6],
  teachWest: [895.7, 120.6],
  teachEast: [921.3, 120.6],

  // The rock face separates this landing from the autumn courtyard below.
  // The right-hand triangular opening houses the passage to the council hall.
  // The western threshold serves the elder, the middle one the sect head.
  hallEast: [577.3, 167.6], hallEastStep: [577.3, 177.7], northEastJunction: [576, 186.9],
  northOverlook: [620.9, 183.2], masterBase: [507, 190], master: [507, 168],
  elderWestBase: [442, 190], elderWest: [442, 168], northWest: [407.5, 185.1],
  northBend: [392.3, 177.7], northLanding: [377.1, 168.5], northStair1: [356.4, 173.1],
  northStair2: [344.6, 185.1], northStair3: [337.7, 198.9], northLow: [330.1, 213.6],
  northLowBend: [310.8, 223.8], fallsEast: [297, 245.9], fallsFoot: [287.3, 259.7],
  fallsCrown: [234.1, 242.2], fallsMid: [213.4, 242.2], fallsWest: [188, 253],
  fallsHead: [165, 268], residenceStair: [151, 251], residenceTurn: [141, 231],
  residenceEntry: [136, 212], springCourt: [119.5, 200.7],
};

const edges = [];
function lane(width, ...points) {
  for (let i = 1; i < points.length; i++) edges.push([points[i - 1], points[i], width]);
}
lane(33, 'gate','gateMouth','gateRoof','gateBack');
lane(18, 'gateBack','stairStart','lowerTurn','lowerBend','lowerWest','westElbow','stairWest','middleRise','stairCross','eastElbow','eastBend','upperTurn','upperBend','upperSteps','courtLanding');
lane(20, 'courtLanding','mapleEast','openCourt','eastCourt','fork');
lane(17, 'fork','hallFoot','hallRise','hallBend','hallTurn','hallLanding','hallBase','hallDoor');
lane(16, 'fork','walkBase','bridgeWest','bridgeMiddle','bambooBank');
lane(9, 'bambooBank','bambooYard','bambooForecourt','bambooDoor');
lane(18, 'courtLanding','mapleWest','westCourt','diningYard','diningDoor');
lane(19, 'westCourt','mapleNorthWest','diningYard');
lane(18, 'mapleNorthWest','northCourt','mapleNorthEast','mapleEastAisle','openCourt');
lane(23, 'mapleEastAisle','eastCourt');
lane(16, 'westCourt','westArch','westBridgeTop','westBridgeBend','westBridgeStairs','westBridgeFoot','wash');
lane(12, 'wash','pondSouth','pondBend','pondEast','pondNorthBend','pondNorth','pondCrest','pondPavilion');
lane(19, 'gateMouth','officeApproach','officeCourt');
lane(9, 'officeCourt','office');
lane(16, 'gateMouth','drillApproach','drillAlley','drillFoot','drillTurn','drillUpper','drillCourt');
// The court is an open floor. Generate adjoining walkable strips from the
// inside edge of its railing and the seven figures' actual foot positions.
// These measurements use original painting pixels (1448 by 1086).
const practiceFloor = [
  [965, 791], [1259, 714], [1381, 826], [1122, 900], [1059, 897], [1041, 891],
];
const practiceFeet = [
  [1164, 750, 7], [1190, 744, 7], [1215, 738, 7], // waiting puppets
  [1036, 799, 13], [1067, 793, 13],                 // western pair
  [1251, 767, 16], [1285, 772, 15],                 // eastern pair
];
const pixelsPerUnit = 1448 / 1000;
const practicePoints = new Map();
function edgeRoom(px, py) {
  // Signed distances to the six inside rail faces of this convex platform.
  let clearance = Infinity;
  for (let i = 0; i < practiceFloor.length; i++) {
    const [ax, ay] = practiceFloor[i], [bx, by] = practiceFloor[(i + 1) % practiceFloor.length];
    const dx = bx - ax, dy = by - ay;
    clearance = Math.min(clearance, (dx * (py - ay) - dy * (px - ax)) / Math.hypot(dx, dy));
  }
  return clearance;
}
function practicePoint(id, x, y) {
  const margin = edgeRoom(x, y);
  if (margin < 3 || practiceFeet.some(([fx, fy, r]) => Math.hypot(fx - x, fy - y) < r + 3)) return;
  practicePoints.set(id, {x, y, margin});
  nodes[id] = [x / pixelsPerUnit, y * 1000 / 1086];
}
function practiceLink(from, to) {
  const a = practicePoints.get(from), b = practicePoints.get(to);
  if (!a || !b) return;
  const dx = b.x - a.x, dy = b.y - a.y;
  let room = Math.min(13, a.margin, b.margin);
  for (const [x, y, radius] of practiceFeet) {
    const t = Math.max(0, Math.min(1, ((x-a.x)*dx + (y-a.y)*dy) / (dx*dx + dy*dy)));
    room = Math.min(room, Math.hypot(x-a.x-t*dx, y-a.y-t*dy) - radius);
  }
  if (room >= 2) lane(2 * ((room - 0.5) / pixelsPerUnit + 1.5), from, to);
}
function practiceId(x, y) {
  return x === 1151 && y === 815 ? 'drill' : 'practice-' + x + '-' + y;
}
for (let y = 719; y < 902; y += 16) {
  for (let x = 975; x < 1381; x += 16) {
    const id = practiceId(x, y);
    practicePoint(id, x, y);
    practiceLink(id, practiceId(x - 16, y));
    for (const dx of [-16, 0, 16]) practiceLink(id, practiceId(x + dx, y - 16));
  }
}
// Connect the southwest stair exactly once to the single terrace above.
practicePoint('drillApron', 1062, 887);
lane(10, 'drillCourt', 'drillApron');
for (const [x,y] of [[1055,879], [1071,879], [1071,895], [1087,879]]) {
  practiceLink('drillApron', practiceId(x, y));
}
lane(29, 'gateApronWest','gate','gateApronEast');
lane(12, 'walkBase','walkLower','walkFoot','walkBend','walkBendIn','walkTurn','walkRise','walkElbow','walkClimb','walkSwitch','walkFlat','walkEast','walkEastBend','walkTurnUp','walkFold','walkHead','walkUpperBend','walkUpper','walkRidge','walkNeck','walkTop');
// On the teaching terrace these two aisles run between the seated disciples.
// The front row, instructor's cushion and hanging chime remain occupied.
lane(6, 'walkTop','teachEntry','teachLeftGap','teach','teachLeftPass','teachWest','teachBackPass','teachEast','teachRightPass','teachRightGap');
lane(5, 'teachRightGap','teachFrontRight','teachFrontCenter','teachEntry');
lane(12, 'hallEast','hallEastStep','northEastJunction','masterBase','elderWestBase','northWest','northBend','northLanding','northStair1','northStair2','northStair3','northLow','northLowBend','northLowTurn','fallsEast','fallsFoot','fallsSlopeEnd','fallsBridgeBend','fallsCrown','fallsMid','fallsWest','fallsHead','residenceStair','residenceTurn','residenceEntry','springCourt');
lane(11, 'northEastJunction','northOverlook');
lane(11, 'masterBase','master');
lane(11, 'elderWestBase','elderWest');

export const outside = {
  title: '听磬崖', image: 'assets/outside.webp', spawn: 'gate', nodes, edges,
  places: [
    {id:'gate', title:'玉磬山门', node:'gate', description:'穿宗门服的值守弟子在西侧案前接待来客。穿过白石门墩之间的石道，沿弯阶上丹枫前庭。'},
    {id:'maple', title:'丹枫前庭', node:'courtLanding', description:'枫树后面是共膳堂。沿树池南边往东走，到桥头可以上问衡堂，也能过桥进修竹院。'},
    {id:'fork', title:'东桥头', node:'fork', description:'向东面对入竹桥。左手边的石阶上问衡堂，直行过桥进修竹院。'},
    {id:'hall', title:'问衡堂', node:'hallDoor', enter:'hall', description:'掌门席居中，议席分列两侧。走到南阶上沿可入堂；堂内东侧门接北崖外廊。'},
    {id:'bamboo', title:'修竹院', usage:'弟子居所', node:'bambooDoor', enter:'bamboo', description:'入竹桥东岸是弟子起居的修竹院。穿过正门就是共用院心，房里摆着床铺，廊上晾着被褥。'},
    {id:'wash', title:'濯尘潭', node:'wash', description:'潭水边搭着净手水廊，檐下备石盆、木勺和布巾。沿弧桥可走近廊口。'},
    {id:'dining', title:'共膳堂', usage:'烹制灵膳', node:'diningDoor', description:'西檐下，山泉沿玉槽落进灵釜，热气从悬起的釜盖下散出。碗盏和食盒摆在分膳案上，再往东就是同门用膳的席位。'},
    {id:'sword', title:'试剑坪', usage:'傀儡对练', node:'drill', description:'两名弟子各对一具机关傀儡练招，后排还有三具待命。沿西南石阶进坪，中间的空场可横穿，两组身边都能走近。'},
    {id:'office', title:'山门值房', node:'office', description:'值守修士穿着宗门服，执简在小案旁核验来客。从案前向东走，便是玉磬山门。'},
    {id:'teach', title:'共修崖台', usage:'集体晨课', node:'teach', description:'循竹栈道上台，三名弟子坐在前排听课。两席之间能走到讲席前，导师身旁悬着石磬。'},
    {id:'hallEast', title:'问衡堂东侧门', node:'hallEast', region:'north', enter:'hall', arrivalNode:'eastDoor', description:'沿两间山居门前的外廊向东走，尽头的石拱通问衡堂。穿堂从南正门出，可回丹枫前庭。'},
    {id:'elder', title:'长老居所', usage:'北崖西室', node:'elderWest', region:'north', description:'书案临窗，卧榻靠里，长老在西室读书、起居。从外廊可走到西室门前查看。'},
    {id:'master', title:'掌门静室', usage:'北崖中室', node:'master', region:'north', description:'中室的卧榻靠着屏风，旁边放着小案。这里供掌门休息静修，可走到门前查看。东首暗门通问衡堂。'},
    {id:'falls', title:'听瀑桥', node:'fallsCrown', region:'north', description:'石桥跨过西涧，桥下是层层跌水。'},
    {id:'spring', title:'听泉院', usage:'弟子居所', node:'springCourt', region:'north', description:'北崖西侧的听泉院是弟子住处，廊房里摆着床铺，檐下晾着衣物。过听瀑桥可到院前查看。'},
  ],
  occluders: [
    // Crown and trunk above the maple planter.
    {frontY:533.1, points:[[426.8, 501.8],[434.4, 487.1],[443.4, 485.3],[437.8, 480.7],[447.5, 474.2],[428.2, 475.1],[435.1, 466.9],[445.4, 459.5],[453, 460.4],[448.2, 455.8],[459.9, 453],[468.9, 447.5],[457.9, 449.4],[449.6, 447.5],[452.3, 438.3],[462, 432.8],[473.1, 427.3],[466.2, 425.4],[475.1, 419],[483.4, 418],[493.1, 410.7],[502.8, 412.5],[509, 407],[516.6, 410.7],[522.8, 411.6],[520, 419],[531.1, 422.7],[537.3, 429.1],[543.5, 430.9],[549, 440.1],[543.5, 442.9],[556.6, 444.8],[569.1, 450.3],[567.7, 458.6],[557.3, 461.3],[571.8, 464.1],[580.8, 464.1],[587.7, 471.5],[581.5, 475.1],[591.2, 477.9],[594.6, 486.2],[587, 484.3],[579.4, 487.1],[572.5, 482.5],[569.1, 486.2],[573.9, 492.6],[576.7, 501.8],[569.8, 499.1],[562.2, 491.7],[555.9, 497.2],[550.4, 491.7],[542.8, 499.1],[539.4, 493.6],[532.5, 499.1],[524.9, 492.6],[516.6, 504.6],[517.3, 514.7],[524.2, 525.8],[513.8, 523.9],[509.7, 529.5],[503.5, 525.8],[497.9, 528.5],[499.3, 521.2],[500.7, 507.4],[497.2, 500],[489, 494.5],[482.7, 498.2],[482, 492.6],[473.1, 505.5],[468.2, 501.8],[458.6, 509.2],[460.6, 499.1],[453, 505.5],[451, 497.2],[440.6, 502.8],[437.8, 497.2]]},
    // Gate roof and front lintel over the entrance stairs.
    {frontY:927.3, points:[[381.2, 837.9],[391.6, 823.2],[538.7, 822.3],[548.3, 837],[545.6, 841.6],[540.1, 843.5],[540.1, 851.7],[522.1, 852.7],[522.1, 862.8],[507.6, 862.8],[507.6, 859.1],[423.3, 859.1],[423.3, 862.8],[408.8, 862.8],[408.8, 852.7],[390.9, 851.7],[390.9, 843.5],[381.2, 841.6]]},
    // Western stone pier and timber brace.
    {frontY:927.3, points:[[402.6, 861],[426.1, 861.9],[428.2, 859.1],[455.1, 859.1],[451.7, 863.7],[444.8, 870.2],[442.7, 884.9],[442.7, 919],[440.6, 927.3],[395.7, 928.2],[395.7, 919],[397.8, 918]]},
    // Eastern stone pier and timber brace.
    {frontY:927.3, points:[[482, 859.1],[509, 859.1],[514.5, 862.8],[526.2, 862.8],[533.1, 918],[535.9, 919],[536.6, 927.3],[489, 927.3],[488.3, 919],[491, 917.1],[491, 881.2],[489.6, 872]]},
    // Alpha silhouettes of the two sparring pairs and three waiting puppets.
    {frontY:690.6, points:[[802.4,665.3],[803.5,664.5],[804.9,664.9],[805.5,666.2],[805.1,668],[807.4,669.9],[808.2,676.3],[807.4,680.9],[806.6,681.9],[807,686.5],[808.2,690.1],[807.7,691.8],[805.9,691.1],[804.2,680.9],[803.5,680.4],[803.3,688.3],[802.1,689.8],[800.8,690.2],[799.5,689.2],[801.5,685.8],[801,682.8],[801.5,680.9],[800.2,680],[800.2,677.3],[800.9,669.9],[802.1,668.4],[802.2,666.2]]},
    {frontY:685.1, points:[[820.5,658.8],[822.9,658.2],[823.5,662.4],[824.7,663.4],[825.5,673.6],[824.2,675.4],[824.7,676.3],[824.2,680],[826.2,683.7],[825.6,684.6],[824.2,684.4],[822.3,682.8],[822.2,674.4],[821.5,675],[819.8,685.5],[818,686.3],[817.5,684.6],[818.7,680.9],[819.1,676.3],[818.1,674.5],[817.5,669],[818.4,663.4],[820.2,662.5],[820.5,661.6],[820.2,659.8]]},
    {frontY:679.6, points:[[837.6,654.2],[838.7,653.4],[840.1,653.8],[840.7,655.2],[840.3,657],[842.7,658.8],[843.4,665.3],[842.7,669.9],[841.8,670.8],[842.2,675.5],[843.4,679.1],[842.9,680.8],[841.1,680],[839.5,669.9],[838.7,669.3],[838.6,677.3],[837.4,678.8],[836,679.2],[834.7,678.2],[836.7,674.7],[836.2,671.7],[836.7,669.9],[835.4,669],[835.4,666.2],[836.1,658.8],[837.4,657.4],[837.4,655.2]]},
    {frontY:735.7, points:[[713.2,709.5],[714.4,708.7],[716.5,710],[717.3,711.3],[717,714.1],[719.4,715],[722,715.2],[723.7,713.2],[723.9,715.9],[721.7,717.8],[720,720.8],[719.3,721.2],[717.2,718.7],[716.4,720.5],[721.1,726.1],[722,731.4],[724,733.4],[723.4,734.2],[720.6,734.2],[719.4,730.7],[717.2,729.5],[716.5,729.6],[716.2,731.6],[715.1,732.4],[712.4,730.6],[710.3,733],[709.6,736.9],[707.6,736.2],[708.4,729.7],[711.2,723.3],[709.4,718.7],[712.7,714.1],[711.2,713.2],[713.1,711.6],[713.2,710.4]]},
    {frontY:730.2, points:[[735.2,701.2],[735.8,700.5],[737.9,700.6],[738.5,702.1],[738.5,704.9],[740.9,706.7],[741.2,708.6],[739.9,713.2],[745.4,726.1],[744.8,727.4],[742.1,726.9],[741.4,726.1],[742.5,724.2],[738.6,718.6],[737.9,718.7],[735,721.5],[734.8,724.2],[733.8,726.1],[733.7,729.7],[731.7,731.4],[729.6,731.3],[729.2,729.7],[731.1,727.9],[732.6,719.6],[735.4,715.9],[732.4,714.7],[731.7,713.2],[732.4,712.3],[734.5,713.1],[736.2,712.2],[735.2,709.7],[732.4,710.9],[729.6,709.2],[729,704.9],[730.3,704.1],[731,706.5],[732.1,707.6],[734.4,706.7],[735.2,701.3]]},
    {frontY:706.3, points:[[863.5,678.2],[865,677.4],[866.4,678.2],[867,680],[866.9,683.7],[867.7,684.6],[871.7,684.6],[872.6,681.3],[873.8,681.9],[873.9,685.5],[872.6,687.2],[869.1,688.1],[866.4,687.2],[865.5,689.2],[865.7,691.1],[869.1,693.2],[871.1,695.7],[871.2,701.3],[873.8,704.9],[872.6,705.7],[869.8,705.5],[868.9,704],[869.2,701.2],[868.2,698.4],[868.4,697.5],[867.7,696.6],[863.6,695.5],[857.3,703],[857.4,706.7],[855.3,707.5],[854,705.8],[854.3,704],[856.2,699.4],[858.8,696.6],[860.2,693.8],[857.5,688.3],[860.8,682.9],[863.1,681.9],[863,679.1]]},
    {frontY:710.9, points:[[888.1,685.5],[889.8,685.1],[890.5,687.3],[891.8,688.3],[891.1,690.1],[893.9,694.8],[892.4,698.4],[894.5,702.1],[895.3,705.8],[897.3,708.6],[897.2,709.5],[896.1,710.1],[894.7,709.3],[893.3,706.6],[891.9,706.5],[890.5,707.6],[889.8,707.5],[889.5,705.8],[888.5,706.4],[885.7,705.6],[883.6,707.6],[882.5,711.3],[880.9,712.1],[880.3,710.4],[882.4,704],[887.7,696.6],[887.1,694.6],[885,697.1],[883.6,697.3],[881.6,693.4],[880.2,693.4],[878.2,691.1],[878.8,690.3],[881.6,691.1],[887,690.1],[886.6,687.4],[887.8,686]]},
    // Front teaching row, western disciple.
    {frontY:134.4, points:[[875.7, 129.8],[877.8, 125.2],[877.8, 121.5],[879.1, 116],[879.1, 112.3],[881.2, 105.9],[884, 105.9],[885.4, 110.5],[884, 114.2],[886, 118.8],[888.1, 124.3],[890.2, 127.1],[890.9, 131.7],[888.8, 134.4],[876.4, 134.4]]},
    // Front teaching row, central disciple.
    {frontY:142.7, points:[[897.1, 138.1],[898.5, 133.5],[900.6, 129.8],[902.6, 123.4],[905.4, 120.6],[904.7, 116.9],[906.1, 113.3],[909.5, 113.3],[911.6, 116],[910.9, 120.6],[913.7, 123.4],[915.1, 132.6],[917.1, 136.3],[917.1, 140],[914.4, 142.7],[898.5, 142.7]]},
    // Front teaching row, eastern disciple.
    {frontY:138.1, points:[[921.3, 132.6],[924, 128],[926.1, 120.6],[928.2, 116.9],[928.2, 112.3],[930.2, 108.7],[933.7, 108.7],[935.1, 112.3],[933.7, 117.9],[937.2, 123.4],[938.5, 129.8],[942, 131.7],[942.7, 135.4],[938.5, 138.1],[924, 138.1]]},
  ],
};
