/** Reconstruct a tangent frame for the glTF textures when the source mesh has no TANGENT accessor. */
export function surfaceTangents(
  positions: number[],
  normals: number[],
  uv: number[],
  indices: number[],
) {
  const tan = new Float32Array(positions.length),
    bitan = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    const du = uv[b * 2] - uv[a * 2],
      dv = uv[b * 2 + 1] - uv[a * 2 + 1];
    const eu = uv[c * 2] - uv[a * 2],
      ev = uv[c * 2 + 1] - uv[a * 2 + 1];
    const det = du * ev - dv * eu;
    if (Math.abs(det) < 1e-10) continue;
    for (let k = 0; k < 3; k++) {
      const d = positions[b * 3 + k] - positions[a * 3 + k],
        e = positions[c * 3 + k] - positions[a * 3 + k];
      const t = (d * ev - e * dv) / det,
        bt = (e * du - d * eu) / det;
      tan[a * 3 + k] += t;
      tan[b * 3 + k] += t;
      tan[c * 3 + k] += t;
      bitan[a * 3 + k] += bt;
      bitan[b * 3 + k] += bt;
      bitan[c * 3 + k] += bt;
    }
  }
  const out = new Float32Array((positions.length / 3) * 4);
  for (let i = 0; i < positions.length / 3; i++) {
    const x = normals[i * 4],
      y = normals[i * 4 + 1],
      z = normals[i * 4 + 2];
    const dot = x * tan[i * 3] + y * tan[i * 3 + 1] + z * tan[i * 3 + 2];
    let tx = tan[i * 3] - x * dot,
      ty = tan[i * 3 + 1] - y * dot,
      tz = tan[i * 3 + 2] - z * dot;
    let len = Math.hypot(tx, ty, tz);
    if (len < 1e-7) {
      tx = Math.abs(y) > 0.9 ? 0 : -z;
      ty = Math.abs(y) > 0.9 ? z : 0;
      tz = Math.abs(y) > 0.9 ? -y : x;
      len = Math.hypot(tx, ty, tz) || 1;
    }
    tx /= len;
    ty /= len;
    tz /= len;
    const handed =
      (y * tz - z * ty) * bitan[i * 3] +
      (z * tx - x * tz) * bitan[i * 3 + 1] +
      (x * ty - y * tx) * bitan[i * 3 + 2];
    out[i * 4] = tx;
    out[i * 4 + 1] = ty;
    out[i * 4 + 2] = tz;
    out[i * 4 + 3] = handed < 0 ? -1 : 1;
  }
  return out;
}

export const pbrSurfaceGlsl = `
#ifdef XF_PBR
uniform sampler2D uNormalTexture, uMetalRoughTexture;
uniform vec4 uSurfaceParameters;
varying vec4 vTangent;
vec3 surfaceNormal(vec3 n) {
  vec3 tangent=vTangent.xyz-n*dot(n,vTangent.xyz);
  tangent*=inversesqrt(max(dot(tangent,tangent),1e-7));
  vec3 bitangent=cross(n,tangent)*vTangent.w;
  vec3 ts=texture2D(uNormalTexture,vModelUV).xyz*2.0-1.0;
  ts.xy*=uSurfaceParameters.x;
  return normalize(tangent*ts.x+bitangent*ts.y+n*ts.z);
}
vec3 sculptLight(vec3 base,vec3 n,float visible) {
  float luminance=dot(base,vec3(.2126,.7152,.0722));
  base=mix(vec3(luminance),base,.86);
  vec3 l=incidentSun(),v=normalize(vec3(1.,.76,1.)),h=normalize(l+v);
  float nl=max(dot(n,l),0.),nv=max(dot(n,v),.025),nh=max(dot(n,h),0.),vh=max(dot(v,h),0.);
  vec4 mr=texture2D(uMetalRoughTexture,vModelUV);
  float rough=clamp(mr.g*uSurfaceParameters.y,.23,1.),metal=clamp(mr.b*uSurfaceParameters.z,0.,1.);
  float a2=pow(rough,4.), denominator=nh*nh*(a2-1.)+1.;
  float distribution=a2/(3.14159*denominator*denominator);
  float k=(rough+1.)*(rough+1.)*.125;
  float masking=(nv/(nv*(1.-k)+k))*(nl/(nl*(1.-k)+k));
  vec3 fresnel=mix(vec3(.04),base,metal);
  fresnel+=(1.-fresnel)*pow(1.-vh,5.);
  vec3 spec=distribution*masking*fresnel/max(4.*nl*nv,.02);
  vec3 sky=mix(vec3(.69,.73,.79),vec3(.86,.89,.93),.5+.5*n.y);
  vec3 sunColor=vec3(.47,.43,.35);
  vec3 diffuse=base*(1.-metal)*(sky*mix(.74,1.,visible)+sunColor*nl*visible);
  // The albedo already records local carving and enamel colour. An overcast
  // sky supplies the broad reflection for rough metal, with a second, direct
  // GGX highlight on its polished edges.
  vec3 reflection=reflect(-v,n);
  vec3 env=mix(vec3(.65,.66,.67),vec3(1.05,1.07,1.10),smoothstep(-.24,.79,reflection.y));
  vec3 indirect=base*metal*env*mix(.86,1.0,visible);
  return diffuse+indirect+min(spec,vec3(.40))*nl*visible*vec3(.66,.64,.58);
}
#endif
`;
