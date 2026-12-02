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
  officeApproach: [384, 934], officeCourt: [310.1, 933.7], office: [275.6, 928.2],
  drillApproach: [539, 934], drillAlley: [625, 927], drillFoot: [650, 908],
  drillTurn: [654, 877], drillUpper: [677, 852], drillCourt: [723.8, 828.7], drill: [842.5, 779],
  drillLower: [754.1, 826], drillEast: [861.2, 758.7], drillWest: [765.2, 766.1],
  drillUpperAisle: [800.4, 702.6], drillRear: [782.5, 698.9], drillFarEast: [879.8, 757.8],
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
  drillApron: [782.5, 822.3],
  drillRingSouth: [799, 804.8],
  drillFront: [808.7, 781.8],
  drillSight: [823.2, 769.8],
  drillGapEast: [832.9, 756.9],
  drillByLeftHeel: [817, 741.3],
  drillAlongRight: [819.1, 724.7],
  drillNorthEast: [813.5, 712.7],
  drillNorthWest: [769.3, 709],
  drillAlongLeft: [764.5, 724.7],
  drillElbow: [772.1, 741.3],
  drillByRightHeel: [770.7, 752.3],
  drillReturn: [772.8, 780.8],
  drillLowerCorner: [782.5, 786.4],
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
  // The other openings serve the meditation rooms. The gallery ends at a railing.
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
// The practice lane enters below the front fighter and circles the feet
// of the standing puppet. Its body masks the rear portion of the loop.
lane(9, 'drillCourt','drillLower','drillApron','drillRingSouth','drill');
lane(12, 'drill','drillSight','drillFront','drillLowerCorner','drillReturn');
lane(6, 'drillReturn','drillWest','drillByRightHeel','drillElbow','drillAlongLeft','drillNorthWest','drillRear','drillUpperAisle','drillNorthEast','drillAlongRight','drillByLeftHeel','drillGapEast','drillSight');
lane(11, 'drill','drillEast','drillFarEast');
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
    {id:'gate', title:'玉磬山门', node:'gate', description:'值门弟子在西侧案前登记。穿过白石门墩之间的石道，沿弯阶上丹枫前庭。'},
    {id:'maple', title:'丹枫前庭', node:'courtLanding', description:'枫树后面是共膳堂。沿树池南边往东走，到桥头可以上问衡堂，也能过桥进修竹院。'},
    {id:'fork', title:'东桥头', node:'fork', description:'向东面对入竹桥。左手边的石阶上问衡堂，直行过桥进修竹院。'},
    {id:'hall', title:'问衡堂', node:'hallDoor', enter:'hall', description:'掌门席居中，议席分列两侧。走到南阶上沿可入堂；堂内东侧门接北崖外廊。'},
    {id:'bamboo', title:'修竹院', usage:'弟子居所', node:'bambooDoor', enter:'bamboo', description:'入竹桥东岸是弟子起居的修竹院。穿过正门就是共用院心，房里摆着床铺，廊上晾着被褥。'},
    {id:'wash', title:'濯尘潭', node:'wash', description:'潭水边搭着净手水廊，檐下备石盆、木勺和布巾。沿弧桥可走近廊口。'},
    {id:'dining', title:'共膳堂', node:'diningDoor', description:'左灶烧水蒸饭，右列摆桌用膳。可以走到灶与桌之间的堂口查看。'},
    {id:'sword', title:'试剑坪', usage:'傀儡对练', node:'drill', description:'六尊人形练武傀儡摆出格挡、出掌与低身进击的姿势。进坪后从前排脚边绕行，可近看中央傀儡。'},
    {id:'office', title:'山门值房', node:'office', description:'值门弟子坐在案后记名。来客站在案前，向东就是玉磬山门。'},
    {id:'teach', title:'共修崖台', usage:'集体晨课', node:'teach', description:'循竹栈道上台，三名弟子坐在前排听课。两席之间能走到讲席前，导师身旁悬着石磬。'},
    {id:'hallEast', title:'问衡堂东侧门', node:'hallEast', region:'north', enter:'hall', arrivalNode:'eastDoor', description:'北崖三道洞门中，东首的暗门接问衡堂。进入后从南正门出，可回丹枫前庭。'},
    {id:'master', title:'北崖静室', node:'master', region:'north', description:'西室有人静坐，中室留着一席空蒲团。从外廊可走到门前查看，东首的暗门接问衡堂。'},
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
    // Standing practice puppet in the centre of the obstacle loop.
    {frontY:764.3, points:[[790.4, 605.9],[792.8, 604.5],[795.2, 606.4],[795.9, 608.7],[794.9, 611.9],[799, 614.2],[801.5, 617.9],[801.5, 623.8],[800.8, 627.5],[799.7, 630.8],[804.9, 634],[810.8, 632.6],[814.6, 634.9],[816.6, 639],[815.6, 645],[813.2, 649.6],[816.3, 659.8],[817, 669.4],[820.1, 684.2],[821.1, 693.8],[819.8, 697.1],[816.3, 700.3],[813.9, 698],[814.6, 693.4],[814.2, 689.2],[812.5, 681.4],[810.4, 675.4],[808.7, 668],[807.3, 660.7],[806.3, 653.3],[803.5, 660.7],[801.8, 666.7],[804.9, 677.3],[805.9, 688.3],[809, 695.7],[811.8, 707.2],[814.6, 715.5],[813.9, 723.3],[813.9, 737.6],[813.9, 744],[817, 749.5],[823.5, 753.7],[824.6, 756.9],[816.3, 758.7],[805.2, 757.8],[804.2, 754.6],[805.2, 751.4],[805.6, 744],[804.9, 733.4],[803.9, 722.8],[802.1, 716.9],[802.8, 711.3],[800.8, 709.9],[799, 713.2],[796.6, 715.5],[794.2, 710.4],[792.5, 700.3],[790.1, 709.5],[789.4, 717.8],[787.3, 724.2],[785.2, 733],[783.8, 741.3],[783.8, 750.9],[782.5, 762.4],[773.1, 764.3],[772.1, 762.4],[773.8, 755.5],[774.9, 752.3],[774.5, 744],[775.9, 731.1],[776.6, 722.8],[777.6, 709],[779.7, 700.3],[778.3, 697.5],[781.1, 688.8],[781.8, 680.5],[782.1, 675],[784.5, 666.7],[780.7, 662.1],[779, 657.9],[776.2, 668.5],[776.2, 674.5],[775.2, 680.9],[774.9, 688.3],[776.2, 692.4],[776.2, 697.1],[774.9, 701.2],[771.4, 701.7],[769, 699.4],[767.6, 695.7],[768, 688.3],[768, 682.3],[767.6, 674],[767.3, 667.6],[768.6, 662.5],[771.1, 662.5],[771.1, 654.2],[771.8, 649.2],[769.7, 646.9],[770.4, 640],[772.8, 634.4],[777.3, 631.2],[783.1, 631.7],[789, 628.9],[790.1, 627.1],[789, 622.5],[789, 617.4],[789.7, 615.1],[788.7, 611.4]]},
    // Front teaching row, western disciple.
    {frontY:134.4, points:[[875.7, 129.8],[877.8, 125.2],[877.8, 121.5],[879.1, 116],[879.1, 112.3],[881.2, 105.9],[884, 105.9],[885.4, 110.5],[884, 114.2],[886, 118.8],[888.1, 124.3],[890.2, 127.1],[890.9, 131.7],[888.8, 134.4],[876.4, 134.4]]},
    // Front teaching row, central disciple.
    {frontY:142.7, points:[[897.1, 138.1],[898.5, 133.5],[900.6, 129.8],[902.6, 123.4],[905.4, 120.6],[904.7, 116.9],[906.1, 113.3],[909.5, 113.3],[911.6, 116],[910.9, 120.6],[913.7, 123.4],[915.1, 132.6],[917.1, 136.3],[917.1, 140],[914.4, 142.7],[898.5, 142.7]]},
    // Front teaching row, eastern disciple.
    {frontY:138.1, points:[[921.3, 132.6],[924, 128],[926.1, 120.6],[928.2, 116.9],[928.2, 112.3],[930.2, 108.7],[933.7, 108.7],[935.1, 112.3],[933.7, 117.9],[937.2, 123.4],[938.5, 129.8],[942, 131.7],[942.7, 135.4],[938.5, 138.1],[924, 138.1]]},
  ],
};
