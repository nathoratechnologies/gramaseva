// Reads stop names and times (nothing else) out of the RTO "time sheet" PDFs of private buses.
// Needs: npm i --no-save pdfjs-dist@4
//   node scripts/read-bus-sheets.mjs <folder> 7     reads <folder>/7.pdf, writes trips-7.json and clean-7.json
// Run it for every PDF, put all names of the clean-*.json files in <folder>/vocab.json, and run it again:
// the known names help to separate headings that are printed together. Then run scripts/build-bus-times.mjs.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';import fs from 'fs';
const dir=process.argv[2];const out=[];const V=fs.existsSync(dir+'/vocab.json')?new Set(JSON.parse(fs.readFileSync(dir+'/vocab.json'))):new Set();const clean=new Set();
function split(x,g,ix){ // one text over several columns: cut it where the pieces sit best in their columns
 const w=x.s.split(" ").filter(Boolean);if(w.length<ix.length)return null;const L=x.s.length;let best=null;
 const pos=[];let p=0;for(const q of w){const i=x.s.indexOf(q,p);pos.push(i);p=i+q.length}
 const go=(k,from,acc,cost)=>{if(best&&cost>=best.c)return;const last=k===ix.length-1;
  for(let to=last?w.length:from+1;to<=w.length-(ix.length-1-k);to++){const t=w.slice(from,to).join(' ');const a=x.x+x.w*pos[from]/L,b=a+x.w*t.length/L;const q=g[ix[k]];
   const c=cost+Math.abs((a+b)/2-(q.l+q.r)/2)+(V.has(t)?0:25);if(last){if(!best||c<best.c)best={c,r:[...acc,{...x,x:a,w:b-a,s:t}]}}else go(k+1,to,[...acc,{...x,x:a,w:b-a,s:t}],c)}};
 go(0,0,[],0);return best?.r??null}
const stat={};
const mins=(s)=>{const m=s.match(/^(\d\d):(\d\d) ?([ap])m$/i);if(!m)return null;return (+m[1]%12+(m[3].toLowerCase()==='p'?12:0))*60+ +m[2]};
const median=a=>[...a].sort((x,y)=>x-y)[a.length>>1];
for(const n of process.argv.slice(3)){
 const d=await getDocument({data:new Uint8Array(fs.readFileSync(`${dir}/${n}.pdf`)),verbosity:0}).promise;const st=stat[n]={pages:d.numPages,ok:0,bad:0,notable:0,trips:0};
 for(let pn=1;pn<=d.numPages;pn++){const pg=await d.getPage(pn);const raw=(await pg.getTextContent()).items.filter(x=>x.str.trim());
  const all=raw.map(x=>x.str).join(' ');const rto=(all.match(/KL-\d\d [A-Za-z]+/)||[''])[0];
  let it=[];for(const x of raw){const X=x.transform[4],Y=x.transform[5],w=x.width,s=x.str;
   // split joined pieces by their share of the width
   const parts=/^(Trip|Day)\b/.test(s)?[...s.matchAll(/Trip|Day|\S.*$/g)].reduce((a,m)=>{a.push([m.index,m[0]]);return a},[]):/\d\d:\d\d/.test(s)&&s.length>9?[...s.matchAll(/\d\d:\d\d( ?[ap]m)?/gi)].map(m=>[m.index,m[0]]):/^(A|D|Via)( (A|D|Via))+$/.test(s)?[...s.matchAll(/A|D|Via/g)].map(m=>[m.index,m[0]]):[[0,s.trim()]];
   const q=s.match(/^(Trip)? ?(Day)? ?(.*)$/);
   if(/^(Trip|Day)\b/.test(s)){let p=0;for(const tok of [q[1],q[2],q[3]])if(tok){const i=s.indexOf(tok,p);it.push({x:X+w*i/s.length,y:Y,w:w*tok.length/s.length,s:tok});p=i+tok.length}}
   else for(const [i,tok] of parts)it.push({x:X+w*i/s.length,y:Y,w:w*tok.length/s.length,s:tok})}
  const trips=it.filter(x=>x.s==='Trip');if(!trips.length){st.notable++;continue}
  for(let k=0;k<trips.length;k++){const T=trips[k],end=trips[k+1]?.y??-1e9;
   const ys=it.filter(x=>x.s==='Via'&&x.y<T.y+1&&x.y>T.y-70).map(x=>x.y);if(!ys.length){st.bad++;continue}const hy=Math.max(...ys);
   const h=it.filter(x=>Math.abs(x.y-hy)<2.5&&/^(A|D|Via)$/.test(x.s)).sort((a,b)=>a.x-b.x);
   if(h.length%3||h.some((x,i)=>x.s!==['A','D','Via'][i%3])){st.bad++;continue}
   const g=[];for(let i=0;i<h.length;i+=3)g.push({a:h[i].x+h[i].w/2,d:h[i+1].x+h[i+1].w/2,v:h[i+2].x+h[i+2].w/2,l:h[i].x,r:h[i+2].x+h[i+2].w,n:[]});
   const names=it.filter(x=>x.y>hy+3&&x.y<T.y+60&&x.x>T.x+20&&!/^(Trip|Day)$/.test(x.s)&&Math.abs(x.y-T.y)<(T.y-hy)+25&&!/:/.test(x.s));
   // a heading sits in the middle of its three columns
   const top=names.filter(x=>x.y<=T.y+ (T.y-hy>14?T.y-hy:3));
   let bad=false,cut=false;const top2=top.flatMap(x=>{const ix=g.map((q,i)=>i).filter(i=>{const c=(g[i].l+g[i].r)/2;return c>x.x-2&&c<x.x+x.w+2});if(ix.length<2)return[x];cut=true;return split(x,g,ix)??[x]});for(const x of top2){const c=x.x+x.w/2;const i=g.reduce((b,q,j)=>Math.abs((q.l+q.r)/2-c)<Math.abs((g[b].l+g[b].r)/2-c)?j:b,0);g[i].n.push(x)}
   for(const q of g){q.name=q.n.sort((a,b)=>Math.abs(a.y-b.y)>3?b.y-a.y:a.x-b.x).map(x=>x.s).join(' ').replace(/\s+/g,' ').trim();if(!q.name)bad=true}
   if(bad){st.bad++;continue}
   if(!cut)for(const q of g)clean.add(q.name);
   const body=it.filter(x=>x.y<hy-3&&x.y>end);
   const rowNo=body.filter(x=>/^\d+$/.test(x.s)&&Math.abs(x.x-T.x)<6).sort((a,b)=>b.y-a.y);
   const tm=[];for(const x of body){if(!/^\d\d:\d\d/.test(x.s))continue;let s=x.s;if(!/[ap]m$/i.test(s)){const ap=body.find(z=>/^[ap]m$/i.test(z.s)&&Math.abs(z.x-x.x)<12&&x.y-z.y>4&&x.y-z.y<13);if(!ap)continue;s+=' '+ap.s;x.yy=(x.y+ap.y)/2}
    const m=mins(s.replace(/(\d)([ap]m)/i,'$1 $2'));if(m!=null)tm.push({m,x:x.x+x.w/2,y:x.yy??x.y})}
   for(const r of rowNo){const row=tm.filter(t=>rowNo.reduce((b,q)=>Math.abs(q.y-t.y)<Math.abs(b.y-t.y)?q:b,r)===r&&Math.abs(t.y-r.y)<8);
    const at=new Map();for(const t of row){let bi=0,bk='a',bd=1e9;g.forEach((q,i)=>{for(const k of ['a','d']){const e=Math.abs(q[k]-t.x);if(e<bd){bd=e;bi=i;bk=k}}});const o=at.get(bi)??{};o[bk]=t.m;at.set(bi,o)}
    if(at.size<2)continue;let s=[...at].map(([i,o])=>({i,n:g[i].name,a:o.a??o.d,d:o.d??o.a}));
    // direction: by time; a trip past midnight wraps
    const up=s.slice().sort((a,b)=>a.i-b.i);const mono=l=>l.every((x,i)=>!i||((x.a-l[i-1].d+1440)%1440)<240);const dur=l=>l.slice(1).reduce((q,x,i)=>q+(x.a-l[i].d+1440)%1440,0);
    const dn=up.slice().reverse();const c=[up,dn].filter(mono).sort((a,b)=>dur(a)-dur(b))[0];if(!c){st.badtrip=(st.badtrip||0)+1;continue}
    st.trips++;out.push([rto,c.map(x=>[x.n,x.a,x.d])])}
   st.ok++}
  pg.cleanup()}
 console.log(n,JSON.stringify(st));await d.destroy()}
fs.writeFileSync(`${dir}/clean-${process.argv[3]}.json`,JSON.stringify([...clean]));fs.writeFileSync(`${dir}/trips-${process.argv[3]}.json`,JSON.stringify(out));
process.exit(0)
