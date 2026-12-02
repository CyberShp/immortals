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
  hallBase: [617, 356], hallDoor: [616, 313],
  bridgeWest: [752, 512], bridgeMiddle: [789, 512], bambooBank: [812, 512],
  bambooYard: [835, 506], bambooDoor: [835, 482],
  mapleNorthWest: [454, 492], northCourt: [503, 470], mapleNorthEast: [565, 474],
  mapleEastAisle: [593, 489], mapleWest: [462, 545], westCourt: [432, 526], diningYard: [441, 481],
  diningDoor: [450, 428], westArch: [392, 494], westBridgeTop: [361, 489],
  westBridgeBend: [324, 497], westBridgeStairs: [291, 516], westBridgeFoot: [264, 550],
  wash: [244, 565], pondSouth: [232, 552], pondBend: [237, 526],
  pondEast: [236, 505], pondNorthBend: [222, 491], pondNorth: [189, 473],
  pondCrest: [164, 469], pondPavilion: [122, 493],
  officeApproach: [384, 934], officeCourt: [309, 929], office: [283, 881],
  drillApproach: [539, 934], drillAlley: [625, 927], drillFoot: [650, 908],
  drillTurn: [654, 877], drillUpper: [677, 852], drillCourt: [723, 829], drill: [808, 761],
  drillLower: [768, 803], drillEast: [852, 766], drillWest: [729, 748],
  drillUpperAisle: [798, 732], drillRear: [843, 706], drillFarEast: [886, 763],
  gateApronWest: [435, 980], gateApronEast: [498, 980],
  walkBase: [729, 511], walkLower: [730, 468], walkFoot: [726, 423],
  walkBend: [716, 393], walkBendIn: [713, 371], walkTurn: [719, 350], walkRise: [745, 333],
  walkElbow: [757, 318], walkClimb: [760, 294], walkSwitch: [781, 280],
  walkFlat: [812, 279], walkEast: [846, 280], walkEastBend: [863, 269],
  walkTurnUp: [870, 248], walkFold: [860, 235], walkHead: [843, 222],
  walkUpperBend: [838, 205], walkUpper: [845, 190], walkRidge: [872, 179],
  walkNeck: [897, 169], walkTop: [908, 152], teach: [913, 126],

  // The rock face separates this landing from the autumn courtyard below.
  // The right-hand triangular opening houses the passage to the council hall.
  // The other openings serve the meditation rooms. The gallery ends at a railing.
  hallEast: [569, 167], hallEastStep: [569, 178], northEastJunction: [569, 189],
  northOverlook: [627, 185], masterBase: [507, 190], master: [507, 168],
  elderWestBase: [442, 190], elderWest: [442, 168], northWest: [406, 182],
  northBend: [387, 170], northLanding: [366, 173], northStair1: [349, 186],
  northStair2: [339, 210], northStair3: [330, 221], northLow: [307, 233],
  northLowBend: [292, 241], fallsEast: [286, 264], fallsFoot: [265, 261],
  fallsCrown: [234, 248], fallsMid: [214, 244], fallsWest: [188, 253],
  fallsHead: [165, 268], residenceStair: [151, 251], residenceTurn: [141, 231],
  residenceEntry: [136, 212], springCourt: [123, 206],
};

const edges = [];
function lane(width, ...points) {
  for (let i = 1; i < points.length; i++) edges.push([points[i - 1], points[i], width]);
}
lane(33, 'gate','gateMouth','gateRoof','gateBack');
lane(18, 'gateBack','stairStart','lowerTurn','lowerBend','lowerWest','westElbow','stairWest','middleRise','stairCross','eastElbow','eastBend','upperTurn','upperBend','upperSteps','courtLanding');
lane(20, 'courtLanding','mapleEast','openCourt','eastCourt','fork');
lane(17, 'fork','hallFoot','hallRise','hallBend','hallTurn','hallLanding','hallBase','hallDoor');
lane(16, 'fork','walkBase','bridgeWest','bridgeMiddle','bambooBank','bambooYard','bambooDoor');
lane(18, 'courtLanding','mapleWest','westCourt','diningYard','diningDoor');
lane(19, 'westCourt','mapleNorthWest','diningYard');
lane(18, 'mapleNorthWest','northCourt','mapleNorthEast','mapleEastAisle','openCourt');
lane(23, 'mapleEastAisle','eastCourt');
lane(16, 'westCourt','westArch','westBridgeTop','westBridgeBend','westBridgeStairs','westBridgeFoot','wash');
lane(12, 'wash','pondSouth','pondBend','pondEast','pondNorthBend','pondNorth','pondCrest','pondPavilion');
lane(19, 'gateMouth','officeApproach','officeCourt','office');
lane(16, 'gateMouth','drillApproach','drillAlley','drillFoot','drillTurn','drillUpper','drillCourt');
lane(31, 'drillCourt','drill');
lane(26, 'drillCourt','drillLower','drill','drillUpperAisle');
lane(26, 'drillLower','drillEast','drillFarEast');
lane(29, 'drill','drillEast');
lane(22, 'drill','drillWest','drillUpperAisle','drillRear');
lane(29, 'gateApronWest','gate','gateApronEast');
lane(12, 'walkBase','walkLower','walkFoot','walkBend','walkBendIn','walkTurn','walkRise','walkElbow','walkClimb','walkSwitch','walkFlat','walkEast','walkEastBend','walkTurnUp','walkFold','walkHead','walkUpperBend','walkUpper','walkRidge','walkNeck','walkTop','teach');
lane(12, 'hallEast','hallEastStep','northEastJunction','masterBase','elderWestBase','northWest','northBend','northLanding','northStair1','northStair2','northStair3','northLow','northLowBend','fallsEast','fallsFoot','fallsCrown','fallsMid','fallsWest','fallsHead','residenceStair','residenceTurn','residenceEntry','springCourt');
lane(11, 'northEastJunction','northOverlook');
lane(11, 'masterBase','master');
lane(11, 'elderWestBase','elderWest');

export const outside = {
  title: '听磬崖', image: 'assets/outside.webp', spawn: 'gate', nodes, edges,
  places: [
    {id:'gate', title:'玉磬山门', node:'gate', description:'山门一侧的石磬悬在石框里。穿过薄檐下的门洞，循弯阶可到丹枫前庭。'},
    {id:'maple', title:'丹枫前庭', node:'courtLanding', description:'沿枫树南缘往东走，石桥前的岔口通问衡堂与修竹院。'},
    {id:'fork', title:'东桥头', node:'fork', description:'向东面对入竹桥。左手边的石阶上问衡堂，直行过桥进修竹院。'},
    {id:'hall', title:'问衡堂', node:'hallDoor', enter:'hall', description:'正阶连着入竹桥头。入堂后从东侧门出，可到北崖静室与听泉院。'},
    {id:'bamboo', title:'修竹院', node:'bambooDoor', enter:'bamboo', description:'从桥头直行过入竹桥，穿过白石砌的三角门洞，便是修竹院。'},
    {id:'wash', title:'濯尘潭', node:'wash', description:'水榭临潭，沿栏杆和石阶可回到丹枫前庭。'},
    {id:'dining', title:'共膳堂', node:'diningDoor', description:'膳堂前檐朝向枫树，开饭时弟子在廊下等候。'},
    {id:'sword', title:'试剑坪', node:'drill', description:'山门东侧的石阶通往试剑坪。'},
    {id:'office', title:'山门值房', node:'office', description:'值门弟子在西侧的木案前登记来客，案旁可望见山门的悬磬。'},
    {id:'teach', title:'共修崖台', node:'teach', description:'沿竹海间的木栈道折返上行，登临崖台。'},
    {id:'hallEast', title:'问衡堂东侧门', node:'hallEast', region:'north', enter:'hall', arrivalNode:'eastDoor', description:'外廊东首的三角洞门内是通问衡堂的侧道。穿堂再出南正门，可回丹枫前庭。'},
    {id:'master', title:'北崖静室', node:'master', region:'north', description:'外廊中间和西侧的洞门通静室。靠东的一扇接问衡堂侧道，可穿堂回到前庭。'},
    {id:'falls', title:'听瀑桥', node:'fallsCrown', region:'north', description:'石桥跨过西涧，桥下是层层跌水。'},
    {id:'spring', title:'听泉院', node:'springCourt', region:'north', description:'听泉院在西涧上方，过桥可回到北崖外廊。'},
  ],
  occluders: [
    // The north aisle passes behind the foliage, with the trunk south of it.
    {frontY:532, points:[[427,498],[440,483],[432,481],[441,471],[434,470],[445,465],[435,459],[443,452],[450,444],[442,440],[452,435],[461,436],[461,428],[470,431],[476,420],[487,419],[488,412],[499,414],[504,407],[512,412],[519,404],[522,413],[530,413],[538,406],[541,417],[552,419],[556,431],[564,435],[568,448],[578,451],[579,460],[586,465],[582,471],[595,482],[589,483],[594,497],[584,492],[584,499],[573,491],[564,506],[554,501],[546,510],[541,504],[533,516],[526,504],[519,503],[509,516],[513,525],[518,529],[501,530],[506,525],[506,513],[501,504],[494,500],[484,510],[479,504],[468,514],[467,506],[456,508],[448,505],[439,508],[441,497]]},
    // The flat slate roof, lintel, brackets and white-stone piers stand on
    // the foreground face of the mountain gate. The opening stays unmasked.
    {frontY:926, points:[[381,839],[391,823],[537,820],[548,840],[547,843],[539,843],[539,852],[521,854],[521,861],[418,862],[417,855],[391,854],[391,844],[381,844]]},
    {frontY:926, points:[[411,852],[432,855],[433,866],[447,861],[443,867],[439,872],[439,918],[431,919],[431,925],[398,926],[398,917],[404,865],[410,864]]},
    {frontY:926, points:[[492,861],[509,863],[508,853],[525,854],[526,865],[530,865],[534,917],[535,925],[501,926],[500,918],[493,918],[492,875],[486,866],[481,861]]},
  ],
};
