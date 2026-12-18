const {cargarApp}=require(process.argv[2]+'/tests/cargar.js');
const a=cargarApp();const M3=a.g('M3'),MKD=a.g('MKD');
const ex=a.g('exById');
const K=['P','M','N','H','CL','CR','SL','SR','EL','ER','WL','WR','GL','GR','HL','HR','KL','KR','AL','AR','LL','LR','TL','TR'];
const r=v=>v&&v.map(x=>Math.round(x*1000)/1000);
const out={};
for(const id of ['squat','pushup']){const D=M3.de(MKD[id],id);const fr=[];
  for(let i=0;i<=24;i++){const J=M3.jointsAt(D,i/24),f={};for(const k of K)if(J[k])f[k]=r(J[k]);
    for(const k of ['left','pu','leftC','up','fwdC'])if(J[k])f[k]=r(J[k]);if(J.bar)f.bar={c:r(J.bar.c),ax:r(J.bar.ax)};fr.push(f);}
  const e=ex(id);out[id]={n:e.n,cam:D.cam,m:e.m||e.mus||null,e:Object.keys(e),frames:fr};}
console.log(JSON.stringify({squat:{n:out.squat.n,keys:out.squat.e,m:out.squat.m,f0:out.squat.frames[0],f12:out.squat.frames[12]},push:{m:out.pushup.m,f0keys:Object.keys(out.pushup.frames[0])}}));
require('fs').writeFileSync(process.argv[3],JSON.stringify(out));
