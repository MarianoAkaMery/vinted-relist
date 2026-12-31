// Original pixel art for the popup and toolbar. Native pixels, no external assets.
import {crc32,deflateSync} from 'node:zlib';
import {writeFileSync,mkdirSync} from 'node:fs';
const palette=['102f29','20533e','428155','76a95f','a8cc70','cce787','e9f9af','f7ffd0','00000000']
  .map(s=>Buffer.from(s.length===6?s+'ff':s,'hex'));
function u32(n){const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;}
function chunk(name,data){
  const part=Buffer.concat([Buffer.from(name),data]);
  return Buffer.concat([u32(data.length),part,u32(crc32(part))]);
}
function canvas(w,h,fill=8){
  const rows=Array.from({length:h},()=>Array(w).fill(fill));
  function rect(x,y,width,height,c){
    for(let i=Math.max(y,0);i<Math.min(h,y+height);i++)
      rows[i].fill(c,Math.max(0,x),Math.min(w,x+width));
  }
  function stamp(x,y,pattern,scale=1){
    pattern.forEach((s,j)=>[...s].forEach((v,i)=>{
      if(v!=='.')rect(x+i*scale,y+j*scale,scale,scale,Number(v));
    }));
  }
  function png(size=w){
    const height=Math.round(h*size/w),data=Buffer.alloc(height*(1+4*size));
    for(let y=0;y<height;y++)for(let x=0;x<size;x++)
      palette[rows[Math.floor(y*h/height)][Math.floor(x*w/size)]].copy(data,y*(1+size*4)+x*4+1);
    return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
      chunk('IHDR',Buffer.concat([u32(size),u32(height),Buffer.from([8,6,0,0,0])])),
      chunk('IDAT',deflateSync(data,{level:9})),chunk('IEND',Buffer.alloc(0))]);
  }
  return {rect,stamp,png};
}
const parcel=[
  '....000000000...', '...07661166650..','..0766611666550.', '.000000000000000',
  '.076666115555320','.075555115555320','.075555555555320','.070055555005320',
  '.060075555007320','.065554554555320','.064455005544320','.055555555554210',
  '.044444444433210','.000000000000000','...00......00...','..000......000..'];
const glyphs={
 R:['111110','110011','110011','111110','111100','110110','110011'],
 E:['111111','110000','110000','111110','110000','110000','111111'],
 L:['110000','110000','110000','110000','110000','110000','111111'],
 I:['1111','0110','0110','0110','0110','0110','1111'],
 S:['011111','110000','110000','011110','000011','000011','111110'],
 T:['111111','111111','001100','001100','001100','001100','001100']};
function scene(){
  const {rect:r,stamp:s,png}=canvas(192,58,5);
  r(0,23,192,18,6);
  for(const [x,y] of [[-5,8],[30,4],[100,13],[140,4],[175,16],[58,27]]){
    r(x,y,19,2,7);r(x+3,y-2,12,2,7);r(x+6,y-4,6,2,7);r(x+21,y+1,3,1,7);
  }
  for(const [x,y] of [[11,5],[90,7],[119,8],[170,5],[159,13],[41,30]]){
    r(x-1,y,3,1,2);r(x,y-1,1,3,2);
  }
  // The foothills use alternating one-pixel flecks rather than gradients.
  for(let x=0;x<192;x++){
    let y=Math.round(36+3*Math.sin(x/12)+2*Math.sin(x/4));
    r(x,y,1,22,4);if(x%2)r(x,y+1,1,1,5);
    y=Math.round(42+2*Math.sin(x/8)+Math.sin(x/3));
    r(x,y,1,15,3);if(!(x%3))r(x,y+2,1,1,4);
  }
  function pine(x,y){
    r(x-1,y+13,3,6,1);
    for(let i=0;i<15;i++){
      const n=Math.floor(i/2)-(i===6||i===10?2:0);
      r(x-n,y+i,n*2+1,1,1);if(n)r(x-n+1,y+i,n,1,3);
      if(i%4===0)r(x-n+1,y+i,1,1,4);
    }
  }
  for(const x of [3,11,101,110,174,181,190])pine(x,30-x%5);
  // Shop with a scalloped awning, display window and door.
  r(126,19,43,29,0);r(128,20,39,26,6);
  r(130,11,35,11,0);r(131,12,33,8,2);r(132,12,31,1,4);
  r(144,9,7,1,0);r(142,10,11,8,0);r(143,11,9,6,5);
  s(145,12,['.000.','0..00','0.000','0....','.000.']);
  for(let i=0;i<10;i++){
    const ex=Math.floor(i/2);
    r(126-ex,18+i,43+ex*2,1,0);
    for(let j=0;j<7;j++){
      const a=127-ex+Math.floor(j*(41+2*ex)/7);
      const b=127-ex+Math.floor((j+1)*(41+2*ex)/7);
      r(a,18+i,b-a,1,j%2?i>6?4:7:i>6?1:3);
    }
  }
  for(let j=0;j<7;j++){
    r(123+j*7,28,7,2,0);r(124+j*7,30,5,1,0);r(124+j*7,27,5,2,j%2?5:2);
  }
  r(131,32,19,11,0);r(132,33,17,8,2);r(133,34,15,6,3);r(140,32,1,10,1);
  for(let i=0;i<4;i++){r(133+i,37-i,2,1,5);r(142+i,37-i,2,1,5);}
  r(153,32,11,15,0);r(154,33,9,13,2);r(155,34,7,6,4);r(155,42,2,1,6);
  r(0,47,192,11,1);r(0,48,192,2,4);r(0,50,192,8,2);
  for(let i=0;i<65;i++)r((i*37)%191,50+i%7,1+i%3,1,i%3?3:1);
  for(const x of [16,25,79,91,170,178])s(x,43,['.6..6','636.3','.1..1','.1221']);
  r(105,51,30,2,1);s(101,20,parcel,2);
  s(137,32,['..6..','..6..','66666','..6..','..6..']);
  // Wordmark in a hand-built seven-row bitmap alphabet.
  function word(x,y,color){
    for(const c of 'RELIST'){
      glyphs[c].forEach((row,j)=>[...row].forEach((v,i)=>{if(v==='1')r(x+i*2,y+j*2,2,2,color);}));
      x+=2*(glyphs[c][0].length+1);
    }
  }
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=2;dy++)word(11+dx,12+dy,0);
  word(11,12,7);
  return png();
}
export function generateArt(dir){
  mkdirSync(dir,{recursive:true});
  const icon=canvas(16,16);icon.stamp(0,0,parcel);
  for(const n of [16,32,48,128])writeFileSync(dir+'/icon-'+n+'.png',icon.png(n));
  writeFileSync(dir+'/armadio.png',scene());
}
