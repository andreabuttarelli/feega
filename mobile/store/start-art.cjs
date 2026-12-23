const fs = require('node:fs');
const { FONT, statusBar } = require('./frame.cjs');

const LAPTOP = { cols: 26, rows: 21 };
const CLOUD = { cols: 27, rows: 17, scale: 27 / 31 };

const artScript = (target) => `
const W=${target.canvas.width},A=${JSON.stringify(target.art)},P=A.pixel;
const LAPTOP=${JSON.stringify(LAPTOP)},CLOUD=${JSON.stringify(CLOUD)};
const BLUE='#004dff',LIGHT='#2f6bff',MID='#0038a8',DEEP='#001a66',ORANGE='#ff5100',SPARK='#ff8a3d',WHITE='#f0eee9';
const hash=(x,y,s)=>{let h=Math.imul(x+374761393,668265263)^Math.imul(y+1274126177,2246822519)^Math.imul(s+3266489917,374761393);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296};
const ctx=document.getElementById('art').getContext('2d');
const dot=(x,y,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,P,P)};
const total=(LAPTOP.cols+CLOUD.cols)*P+A.gap,laptopX=Math.round((W-total)/2/P)*P,cloudX=laptopX+LAPTOP.cols*P+A.gap;
const floor=A.drawTop+LAPTOP.rows*P;

const drawLaptop=()=>{
  const lines=[{row:6,len:8,color:ORANGE},{row:9,len:11,color:WHITE},{row:11,len:6,color:ORANGE},{row:14,len:9,color:WHITE}];
  for(let y=0;y<=16;y++)for(let x=3;x<=22;x++){
    const rim=y===0||y===16||x===3||x===22;
    const line=lines.find((l)=>l.row===y&&x>=6&&x<6+l.len);
    dot(laptopX+x*P,A.drawTop+y*P,rim?BLUE:line?line.color:DEEP);
  }
  for(const [x,y] of [[3,0],[3,7],[22,3],[22,4],[10,16],[17,16]])dot(laptopX+x*P,A.drawTop+y*P,WHITE);
  for(let x=0;x<LAPTOP.cols;x++){
    dot(laptopX+x*P,A.drawTop+18*P,BLUE);
    dot(laptopX+x*P,A.drawTop+19*P,[3,9,15,21].includes(x)?WHITE:MID);
    dot(laptopX+x*P,A.drawTop+20*P,BLUE);
  }
};

const inCloud=(x,y)=>{
  const {cols,rows,scale}=CLOUD,cx=(x+.5)/scale,cy=(y+.5)/scale,total=rows/scale,r=3.5,wide=cols/scale;
  const circle=(a,b,rad)=>(cx-a)**2+(cy-b)**2<=rad*rad;
  const bumps=circle(8,9.5,5.2)||circle(19,8.2,8.2)||circle(26.5,10.5,4.6);
  const ends=circle(r,total-r,r)||circle(wide-r,total-r,r);
  const body=cx>=r&&cx<=wide-r&&cy>=total-7;
  return bumps||ends||body;
};
const cloudColor=(x,y)=>{
  const t=(y/CLOUD.rows)*.7+(x/CLOUD.cols)*.3+(hash(x,y,3)-.5)*.1;
  if(y>=CLOUD.rows-1)return DEEP;
  if(t<.2)return hash(x,y,8)<.12?WHITE:LIGHT;
  if(t<.5)return BLUE;
  if(t<.78)return MID;
  return DEEP;
};
const drawCloud=()=>{
  const top=floor-CLOUD.rows*P;
  for(let y=0;y<CLOUD.rows;y++)for(let x=0;x<CLOUD.cols;x++)if(inCloud(x,y))dot(cloudX+x*P,top+y*P,cloudColor(x,y));
};

const DASH=8,SHOWN=8;
const stream=(startCell,mergeCell,rows,colors,phase)=>{
  const turn=Math.abs(mergeCell-startCell),straight=rows-turn,dir=Math.sign(mergeCell-startCell),y0=floor+P;
  for(let k=0;k<rows;k++){
    const q=(k+phase)%DASH;
    if(q>=SHOWN)continue;
    const x=k<straight?startCell:startCell+dir*(k-straight+1);
    dot(x*P,y0+k*P,colors[q]);
    dot((x+1)*P,y0+k*P,colors[q]);
  }
};
const rows=Math.floor((A.frameTop-floor-P)/P),merge=Math.round(W/2/P);
drawLaptop();
drawCloud();
stream(Math.round((laptopX+LAPTOP.cols/2*P)/P),merge,rows,[MID,MID,BLUE,BLUE,ORANGE,ORANGE,SPARK,WHITE],0);
stream(Math.round((cloudX+Math.floor(CLOUD.cols/2)*P)/P),merge,rows,[DEEP,MID,MID,BLUE,BLUE,LIGHT,LIGHT,WHITE],4);`;

const startPage = (target, image, headline) => `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Bdo;src:url(data:font/ttf;base64,${fs.readFileSync(FONT).toString('base64')});font-weight:500}
html,body{margin:0;background:#0a0a0a}
#c{position:relative;width:${target.canvas.width}px;height:${target.canvas.height}px;overflow:hidden;background:#0a0a0a}
canvas{position:absolute;left:0;top:0}
h1{position:absolute;left:0;right:0;top:${target.art.headTop}px;margin:0;padding:0 90px;text-align:center;font:500 ${target.font}px/1.02 Bdo,sans-serif;letter-spacing:-0.045em;color:#fff;text-wrap:balance}
.frame{position:absolute;left:${(target.canvas.width - target.frameWidth) / 2 - target.border}px;top:${target.art.frameTop}px;width:${target.frameWidth}px;border:${target.border}px solid #26262a;border-radius:${target.radius}px;background:#0d0d0d;overflow:hidden;min-height:${target.canvas.height}px;box-shadow:0 0 0 2px #3a3a40}
.frame img{display:block;width:100%}
.bar{display:flex;align-items:center;justify-content:space-between;background:#0d0d0d;color:#fff;font:600 1em -apple-system,Helvetica,sans-serif;box-sizing:border-box}
.bar svg{width:auto}
</style><div id="c"><canvas id="art" width="${target.canvas.width}" height="${target.canvas.height}"></canvas><h1>${headline}</h1><div class="frame">${statusBar(target)}<img src="${image}"></div></div>
<script>${artScript(target)}</script>`;

module.exports = { startPage };
