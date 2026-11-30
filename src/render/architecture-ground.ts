/** Stone paths share the architecture's world axes and stone-grain atlas.
 * The painted landscape stays visible outside surveyed paved rectangles and
 * through moss/grass. No tiles or navigation geometry are added to the map.
 */
export const groundSurfaceGlsl = `
uniform sampler2D uGroundTexture;
uniform mat3 uWorldTransformMatrix;
float stoneHash(vec2 p) {
  return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);
}
float stoneRect(vec2 p,vec4 bounds) {
  vec2 edge=min(p-bounds.xy,bounds.zw-p);
  return smoothstep(0.0,.18,min(edge.x,edge.y));
}
float pavedPath(vec2 p) {
  float a=stoneRect(p,vec4(22.3,.5,31.2,7.8));
  a=max(a,stoneRect(p,vec4(31.8,6.7,43.2,7.85)));
  a=max(a,stoneRect(p,vec4(31.3,1.2,42.7,2.65)));
  a=max(a,stoneRect(p,vec4(38.0,2.4,39.2,6.8)));
  return max(a,stoneRect(p,vec4(32.0,-4.8,37.0,.5)));
}
vec4 stoneSurface(vec3 p,vec2 paintedUV) {
  vec3 painted=texture2D(uGroundTexture,paintedUV).rgb;
  float chroma=max(painted.r,max(painted.g,painted.b))-min(painted.r,min(painted.g,painted.b));
  // Leave planted margins and the blue ceremonial carpet in the painting.
  float neutral=1.0-smoothstep(.055,.14,chroma);
  float coverage=pavedPath(p.xz)*neutral;
  vec2 wear=.004*vec2(sin(p.z*7.1+cos(p.x*9.1)),sin(p.x*8.2+cos(p.z*5.9)));
  vec2 grid=(p.xz+wear)/vec2(.26,.24);
  float row=floor(grid.y);
  grid.x+=mod(row,2.0)*.22;
  vec2 cell=floor(grid), local=fract(grid);
  vec2 distanceToEdge=min(local,1.0-local)*vec2(.26,.24);
  float edge=min(distanceToEdge.x,distanceToEdge.y);
  float aa=clamp(.52/(85.21*length(uWorldTransformMatrix[0].xy)),.002,.025);
  float joint=.004+stoneHash(cell+vec2(19.3,7.1))*.003;
  float face=smoothstep(joint-aa,joint+.004+aa,edge);
  float variation=stoneHash(cell);
  vec3 grain=sampleFinish(p.xz*1.35,vec2(0.0));
  float grainValue=dot(grain,vec3(.333333))-.5;
  vec2 spread=vec2(14.0/4997.0,10.0/2320.0);
  vec3 broad=.25*(texture2D(uGroundTexture,paintedUV+spread).rgb
                +texture2D(uGroundTexture,paintedUV-spread).rgb
                +texture2D(uGroundTexture,paintedUV+vec2(spread.x,-spread.y)).rgb
                +texture2D(uGroundTexture,paintedUV+vec2(-spread.x,spread.y)).rgb);
  float luminance=dot(broad,vec3(.2126,.7152,.0722));
  vec3 palette=mix(broad,vec3(luminance),.45)*vec3(.985,1.012,.998);
  vec3 stone=palette+(variation-.5)*.045+grainValue*.055;
  float bevel=smoothstep(.008,.014,edge)*(1.0-smoothstep(.014,.027,edge));
  stone+=bevel*.015;
  return vec4(mix(palette*.79,stone,face),coverage*.92);
}
`;
