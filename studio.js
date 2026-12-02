'use strict';
const el=id=>document.getElementById(id), num=id=>Number(el(id).value);
const N=64, circle=Array.from({length:N},(_,i)=>2*Math.PI*i/N);
let shape=circle.map(a=>[Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.45,Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.45]);
let faces=[], yaw=.42,pitch=.24,last;
function bounds(p){return [0,1].map(k=>[Math.min(...p.map(v=>v[k])),Math.max(...p.map(v=>v[k]))])}
function normalize(p){const b=bounds(p);return p.map(v=>v.map((x,k)=>(x-b[k][0])/(b[k][1]-b[k][0])-.5))}
shape=normalize(shape);
let pending=false, loadId=0, partsFromChat=[];
const task='Рассмотри приложенную фотографию кожаного изделия. Назови видимые детали и отдельно допущения по скрытым частям. Верни JSON без Markdown вида {"parts":[{"name":"Перед","points":[[0,0],[1,0],[1,1],[0,1]]}]}. Для каждой детали предложи приблизительный плоский контур для бумажного макета. Точки в порядке обхода без повторения первой, координаты от 0 до 1, одинаковый масштаб по X и Y внутри детали. Используй простые выпуклые контуры. Размеры мастер задаст отдельно.';
el('task').value=task;
el('copyTask').onclick=async()=>{try{await navigator.clipboard.writeText(task);el('copyTask').textContent='Скопировано'}catch{el('task').select()}};
function applyPart(){const p=partsFromChat[el('piece').selectedIndex];shape=normalize(p.points);const b=bounds(p.points);el('h').value=Math.min(2000,Math.max(10,Math.round(num('w')*(b[1][1]-b[1][0])/(b[0][1]-b[0][0]))));el('mode').value='flat';pending=false;update()}
el('piece').onchange=applyPart;
el('importParts').onclick=()=>{try{
 const {parts}=JSON.parse(el('answer').value.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/g,''));
 if(!Array.isArray(parts)||!parts.length||parts.length>80)throw Error();
 for(const p of parts){if(typeof p.name!=='string'||!Array.isArray(p.points)||p.points.length<3||p.points.length>512||p.points.some(v=>!Array.isArray(v)||v.length!==2||v.some(x=>!Number.isFinite(x)||x<0||x>1))||bounds(p.points).some(([a,b])=>b-a<.001))throw Error();
 const center=p.points.reduce((a,v)=>a.map((x,k)=>x+v[k]/p.points.length),[0,0]);
 const radial=circle.map(a=>{let reach=0;const dx=Math.cos(a),dy=Math.sin(a);p.points.forEach((v,i)=>{const q=p.points[(i+1)%p.points.length],ex=q[0]-v[0],ey=q[1]-v[1],den=dx*ey-dy*ex;if(Math.abs(den)<1e-10)return;const x=v[0]-center[0],y=v[1]-center[1],t=(x*ey-y*ex)/den,k=(x*dy-y*dx)/den;if(k>=0&&k<=1)reach=Math.max(reach,t)});if(reach<=0)throw Error();return [dx*reach,dy*reach]});p.points=radial}
 partsFromChat=parts;el('piece').replaceChildren(...parts.map(p=>new Option(p.name)));el('pieceLabel').hidden=false;el('accept').hidden=true;applyPart();el('msg').textContent='Выберите деталь и задайте её реальные размеры. Контуры из чата — гипотеза для примерки.';
 }catch{el('msg').textContent='Проверьте JSON с именами и простыми контурами деталей.'}};
el('accept').onclick=()=>{pending=false;el('accept').hidden=true;el('mode').value='flat';el('msg').textContent='Контур принят. Укажите реальные размеры.';update()};
el('file').onchange=async()=>{
 const file=el('file').files[0];if(!file)return;
 const ticket=++loadId;pending=true;el('review').hidden=false;el('accept').hidden=true;el('complex').open=false;el('answer').value='';el('pieceLabel').hidden=true;el('photo').hidden=true;el('msg').textContent='Оценка контура на устройстве…';update();const url=URL.createObjectURL(file),img=new Image();img.src=url;
 try{await img.decode();if(ticket!==loadId)return;const c=document.createElement('canvas'),s=220/Math.max(img.width,img.height);
 c.width=Math.max(2,Math.round(img.width*s));c.height=Math.max(2,Math.round(img.height*s));
 const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
 const data=ctx.getImageData(0,0,c.width,c.height).data;
 const corners=[0,c.width-1,c.width*(c.height-1),c.width*c.height-1];
 const bg=[0,1,2].map(k=>corners.map(i=>data[4*i+k]).sort((a,b)=>a-b)[1]);
 const mask=new Uint8Array(c.width*c.height);let sx=0,sy=0,count=0;
 for(let i=0;i<mask.length;i++){if(Math.hypot(...bg.map((b,k)=>data[4*i+k]-b))>65){mask[i]=1;sx+=i%c.width;sy+=Math.floor(i/c.width);count++}}
 if(count<60||count>mask.length*.9)throw Error('Контур не выделен. Выберите фото на контрастном однотонном фоне.');
 const cx=sx/count,cy=sy/count;
 const pts=circle.map(a=>{let end=0;for(let r=1;r<320;r++){const x=Math.round(cx+r*Math.cos(a)),y=Math.round(cy+r*Math.sin(a));if(x<0||y<0||x>=c.width||y>=c.height)break;if(mask[y*c.width+x])end=r}return [cx+end*Math.cos(a),cy+end*Math.sin(a)]});
 const b=bounds(pts);if(b.some(([l,r])=>r-l<5))throw Error('Слишком узкий контур.');
 shape=normalize(pts);el('h').value=Math.min(2000,Math.max(10,Math.round(num('w')*(b[1][1]-b[1][0])/(b[0][1]-b[0][0]))));
 const fill=count/(c.width*c.height);let edges=0;for(let i=c.width;i<mask.length;i++){if(mask[i]&&mask[i-1]&&Math.abs(data[i*4]-data[(i-1)*4])>30)edges++}const uncertain=edges/count>.035||!mask[Math.round(cy)*c.width+Math.round(cx)]||fill<.07;ctx.strokeStyle='#00dd9a';ctx.lineWidth=2;ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.stroke();el('accept').hidden=false;el('complex').open=uncertain;const thumb=el('photo');thumb.src=c.toDataURL();thumb.hidden=false;el('msg').textContent=uncertain?'Контур неоднозначен. Для изделия из нескольких частей доступен разбор в чате.':'Зелёная линия показывает предполагаемый край. Это одна плоская деталь?';update();
 }catch(e){if(ticket!==loadId)return;el('complex').open=true;el('msg').textContent=e.message||'Не удалось прочитать фото.'}finally{URL.revokeObjectURL(url)}
};
function save(name,body,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)}
const rect=(w,h)=>[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]];
function inside(p,poly){let ok=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [x,y]=poly[i],[u,v]=poly[j];if((y>p[1])!==(v>p[1])&&p[0]<(u-x)*(p[1]-y)/(v-y)+x)ok=!ok}return ok}
function update(){
 const bag=el('mode').value==='bag',zip=bag&&el('zip').checked;
 el('zipLabel').hidden=!bag;el('zipSize').hidden=!zip;el('depthLabel').hidden=!bag;el('bendLabel').hidden=bag;
 el('bendLabel').hidden=el('mode').value!=='shell';if(pending){faces=[];el('flat').replaceChildren();el('obj').disabled=true;el('fit').textContent='Сначала подтвердите контур или загрузите разбор.';draw();return}const fields=['w','h','bw','bh',bag?'d':'bend',...(zip?['zl']:[])];
 el('flat').replaceChildren();faces=[];el('obj').disabled=true;
 if(fields.some(id=>!el(id).value||!el(id).validity.valid)){el('fit').textContent='Проверьте диапазоны размеров.';draw();return}
 const W=num('w'),H=num('h'),D=num('d'),p=shape.map(([x,y])=>[x*W,y*H]),parts=[];
 const angle=num('bend')*Math.PI/180,R=W/angle;
 const map=([x,y],z)=>bag?[x,y,z]:el('mode').value==='flat'?[x,y,0]:[R*Math.sin(x/R),y,R*(Math.cos(x/R)-1)];
 const face=(vertices,shade)=>faces.push({vertices,shade});
 const slot=zip?rect(num('zl'),6).map(([x,y])=>[x,y-H*.15]):[];
 if(zip&&slot.some((v,i)=>Array.from({length:51},(_,j)=>v.map((x,k)=>x+(slot[(i+1)%4][k]-x)*j/50)).some(q=>!inside(q,p)))){el('fit').textContent='Прорезь выходит за контур. Уменьшите длину молнии.';draw();return}
 for(let i=0;i<N;i++){const a=p[i],b=p[(i+1)%N];
 // Subdivide the fan radially so the rounded shell follows its cylindrical profile.
 for(let k=0;k<8;k++){const v=[a.map(x=>x*k/8),a.map(x=>x*(k+1)/8),b.map(x=>x*(k+1)/8),b.map(x=>x*k/8)];face((k?v:v.slice(0,3)).map(q=>map(q,D/2)),.98)}
 if(bag){face([[0,0,-D/2],map(b,-D/2),map(a,-D/2)],.85);face([map(a,D/2),map(b,D/2),map(b,-D/2),map(a,-D/2)],.69)}}
 if(zip)face(slot.map(q=>map(q,D/2+.5)),.25);
 parts.push([bag?'Перед':'Накладка',p,slot]);
 if(bag){parts.push(['Спинка',p,[]]);for(let k=0;k<4;k++){let len=0;for(let i=k*16;i<(k+1)*16;i++)len+=Math.hypot(...p[i].map((x,j)=>x-p[(i+1)%N][j]));parts.push(['Боковина '+(k+1),rect(len,D),[]])}}
 let oversized=0;
 for(const [name,outline,hole] of parts){const b=bounds(outline),width=b[0][1]-b[0][0],height=b[1][1]-b[1][0],bw=num('bw'),bh=num('bh');
 const fits=(x,y)=>x+4<=bw&&y+4<=bh;const rotated=!fits(width,height)&&fits(height,width),ok=fits(width,height)||rotated;if(!ok)oversized++;
 const coords=pts=>pts.map(([x,y])=>{x-=b[0][0];y-=b[1][0];return (2+(rotated?height-y:x)).toFixed(3)+','+(2+(rotated?x:y)).toFixed(3)}).join(' ');
 const lines=[outline,...(hole.length?[hole]:[])].map(v=>'<polygon points="'+coords(v)+'" fill="none" stroke="black" stroke-width=".25"/>').join('');
 const svg=(w,h)=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'mm" height="'+h+'mm" viewBox="0 0 '+w+' '+h+'">'+lines+'</svg>';
 const item=document.createElement('figure');item.innerHTML=svg((rotated?height:width)+4,(rotated?width:height)+4)+'<figcaption>'+name+' · '+width.toFixed(1)+' × '+height.toFixed(1)+' мм</figcaption>';
 const btn=document.createElement('button');btn.textContent=ok?'SVG 1:1':'Вне поля';btn.disabled=!ok;btn.onclick=()=>save(name+'.svg',svg(bw,bh),'image/svg+xml');item.append(btn);el('flat').append(item)}
 el('fit').textContent=oversized?'Деталей вне поля: '+oversized+'. Увеличьте поле или уменьшите изделие.':'Все детали помещаются в выбранное поле с отступом 2 мм.';
 el('obj').disabled=false;draw()
}
function draw(){const c=el('view'),ctx=c.getContext('2d'),w=c.width=c.clientWidth*1.5,h=c.height=c.clientHeight*1.5;if(!faces.length)return;
 const project=([x,y,z])=>{const u=x*Math.cos(yaw)+z*Math.sin(yaw),v=z*Math.cos(yaw)-x*Math.sin(yaw);return [u,y*Math.cos(pitch)-v*Math.sin(pitch),v*Math.cos(pitch)+y*Math.sin(pitch)]};
 const scale=.75*Math.min(w/num('w'),h/num('h'),Math.min(w,h)/(el('mode').value==='bag'?num('d'):1));
 const polys=faces.map(f=>({...f,p:f.vertices.map(project)})).sort((a,b)=>a.p.reduce((s,v)=>s+v[2],0)/a.p.length-b.p.reduce((s,v)=>s+v[2],0)/b.p.length);
 const rgb=el('color').value.slice(1).match(/../g).map(s=>parseInt(s,16));
 for(const {p,shade} of polys){const a=p[0],b=p[1],c=p[2],u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]),n=u.map((_,i)=>u[(i+1)%3]*v[(i+2)%3]-u[(i+2)%3]*v[(i+1)%3]);const light=.65+.4*Math.abs((n[0]*.3-n[1]*.4+n[2]*.85)/(Math.hypot(...n)||1));ctx.fillStyle=ctx.strokeStyle='rgb('+rgb.map(x=>Math.round(x*shade*light)).join(',')+')';ctx.beginPath();p.forEach(([x,y],i)=>ctx[i?'lineTo':'moveTo'](w/2+x*scale,h/2+y*scale));ctx.closePath();ctx.fill();ctx.lineWidth=.5;ctx.stroke()}}
el('obj').onclick=()=>{let index=1;const rows=['# units: mm'];for(const f of faces){rows.push(...f.vertices.map(([x,y,z])=>'v '+[x,-y,z].join(' ')),'f '+f.vertices.map(()=>index++).join(' '))}save('leather-model.obj',rows.join('\n'),'text/plain')};
const view=el('view');view.onpointerdown=e=>{view.setPointerCapture(e.pointerId);last=[e.clientX,e.clientY]};view.onpointermove=e=>{if(last){yaw+=(e.clientX-last[0])*.012;pitch+=(e.clientY-last[1])*.012;last=[e.clientX,e.clientY];draw()}};view.onlostpointercapture=()=>last=null;
document.querySelectorAll('input:not([type=file]),select').forEach(n=>n.oninput=update);window.onresize=draw;update();
