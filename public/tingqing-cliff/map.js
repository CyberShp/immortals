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
  pondCrest: [164, 469], pondPavilion: [132, 485],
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
  // The hall's east doorway connects these galleries to the south entrance.
  hallEast: [639, 188], northEastEnd: [626, 185], elderEastBase: [566, 190],
  elderEast: [566, 168], masterBase: [506, 191], master: [506, 169],
  elderWestBase: [447, 189], elderWest: [447, 165], northWest: [406, 182],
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
lane(12, 'hallEast','northEastEnd','elderEastBase','masterBase','elderWestBase','northWest','northBend','northLanding','northStair1','northStair2','northStair3','northLow','northLowBend','fallsEast','fallsFoot','fallsCrown','fallsMid','fallsWest','fallsHead','residenceStair','residenceTurn','residenceEntry','springCourt');
lane(11, 'elderEastBase','elderEast');
lane(11, 'masterBase','master');
lane(11, 'elderWestBase','elderWest');

export const outside = {
  title: '听磬崖', image: 'assets/outside.webp', spawn: 'gate', nodes, edges,
  places: [
    {id:'gate', title:'玉磬山门', node:'gate', description:'穿过鹤立的山门，沿石阶上行便到丹枫前庭。'},
    {id:'maple', title:'丹枫前庭', node:'courtLanding', description:'沿枫树南缘往东走，石桥前的岔口通问衡堂与修竹院。'},
    {id:'fork', title:'东桥头', node:'fork', description:'向东面对入竹桥。左手边的石阶上问衡堂，直行过桥进修竹院。'},
    {id:'hall', title:'问衡堂', node:'hallDoor', enter:'hall', description:'正阶连着入竹桥头。入堂后从东侧门出，可到北崖静室与听泉院。'},
    {id:'bamboo', title:'修竹院', node:'bambooDoor', enter:'bamboo', description:'从桥头直行过入竹桥，穿过月洞门进修竹院。'},
    {id:'wash', title:'濯尘潭', node:'wash', description:'水榭临潭，沿栏杆和石阶可回到丹枫前庭。'},
    {id:'dining', title:'共膳堂', node:'diningDoor', description:'膳堂前檐朝向枫树，开饭时弟子在廊下等候。'},
    {id:'sword', title:'试剑坪', node:'drill', description:'山门东侧的石阶通往试剑坪。'},
    {id:'office', title:'山门值房', node:'office', description:'值门弟子在西侧的灯下登记来客。'},
    {id:'teach', title:'共修崖台', node:'teach', description:'沿竹海间的木栈道折返上行，登临崖台。'},
    {id:'hallEast', title:'问衡堂东侧门', node:'hallEast', region:'north', enter:'hall', arrivalNode:'eastDoor', description:'经廊下侧门回问衡堂，再从南正门出可回枫庭。'},
    {id:'master', title:'北崖静室', node:'master', region:'north', description:'崖壁间并列三间静室，外廊经问衡堂东侧门连回前庭。'},
    {id:'falls', title:'听瀑桥', node:'fallsCrown', region:'north', description:'石桥跨过西涧，桥下是层层跌水。'},
    {id:'spring', title:'听泉院', node:'springCourt', region:'north', description:'听泉院在西涧上方，过桥可回到北崖外廊。'},
  ],
  occluders: [
    // The north aisle passes behind the foliage, with the trunk south of it.
    {frontY:535, points:[[440,469],[450,466],[458,451],[470,449],[475,434],[493,431],[502,420],[518,427],[529,424],[540,436],[550,435],[556,448],[567,453],[574,468],[566,470],[579,489],[566,487],[564,499],[548,490],[540,498],[526,491],[520,480],[511,492],[518,506],[508,513],[505,529],[501,530],[504,509],[499,500],[492,496],[480,507],[477,496],[467,503],[458,493],[444,500],[451,482],[440,484]]},
    // A character's feet pass under this roof on the rear flight of stairs.
    {frontY:892, points:[[400,811],[408,821],[422,823],[438,816],[454,814],[477,814],[497,815],[515,821],[526,815],[541,802],[538,823],[534,835],[521,850],[512,853],[511,864],[500,864],[494,855],[428,855],[419,863],[408,862],[407,852],[396,847],[388,833],[386,816],[394,823]]},
    {frontY:883, points:[[405,847],[423,847],[421,903],[408,905]]},
    {frontY:883, points:[[497,847],[514,847],[510,903],[497,904]]},
  ],
};
