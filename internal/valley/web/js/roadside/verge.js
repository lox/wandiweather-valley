// Two-metre samples are smooth across the mown strip but retain sharp
// changes of vegetation at property boundaries and field gates.
export const vergeGLSL = `
uniform highp sampler2D uVerge;
vec3 roadside(vec2 p) {
  if (p.x < -1640.0 || p.x>365.0 || p.y< -5785.0 || p.y>1570.0) return vec3(99,0,0);
  float t=(p.y+6144.0)*0.5;
  vec4 a=texelFetch(uVerge,ivec2(0,int(t)),0), b=texelFetch(uVerge,ivec2(0,int(t)+1),0);
  vec2 r=mix(a.xy,b.xy,fract(t));
  if(abs(r.y)<.04 || abs(p.x-r.x)>95.0) return vec3(99,0,0);
  float d=(p.x-r.x)*r.y;
  vec2 sides=fract(t)<0.5?a.zw:b.zw;
  float k=d>0.0?sides.x:sides.y;
  float strength=step(0.5,k)*(1.0-smoothstep(8.0,12.5,abs(d)));
  return vec3(abs(d),k,strength);
}
bool summerField(vec2 p, float d) {
  if(p.y< -3310.0 || p.y> -2900.0 || d<9.0 || d>49.0)return false;
  int row=int((p.y+6144.0)*.5);
  return p.x>texelFetch(uVerge,ivec2(0,row),0).x;
}
`;
