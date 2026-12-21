const F=require('../src/core.js'); const C=F.C;
function land(bx,by,v){const tr=F.predict({x:bx,y:by,vx:v.vx,vy:v.vy},2.5);for(const s of tr)for(const e of s.ev){if(e==='table:1')return s.x;if(e==='table:-1'||e==='floor')return null;}return null;}
const r=F.rng(5); let tot=0,inb=0,miss=0;
for(const [zone,by] of [['peito',1.16],['coxa',0.68],['cabeca',1.75],['pe',0.25]]) for(const bx of [-1.6,-2.0,-2.4]) for(const aim of [0.08,0.6,0.95]){
  const xs=[];for(const [nx,ny] of [[0,0],[-1,-1],[1,1],[-1,1],[1,-1]]){let k=0;const rnd={normal:()=>k++===0?nx:ny,next:()=>.5};const lx=land(bx,by,F.attackVelocity(bx,by,-1,aim,zone,rnd,null,0.7,false));if(lx!==null)xs.push(lx);}
  if(!xs.length) continue; const lo=Math.min(...xs),hi=Math.max(...xs);
  for(let i=0;i<300;i++){const lx=land(bx,by,F.attackVelocity(bx,by,-1,aim,zone,r,null,0.7,false));tot++; if(lx===null)miss++; else if(lx>=lo&&lx<=hi)inb++;}
}
console.log('cobertura da faixa', (inb/tot).toFixed(3), 'fora da mesa', (miss/tot).toFixed(3), 'n', tot);
