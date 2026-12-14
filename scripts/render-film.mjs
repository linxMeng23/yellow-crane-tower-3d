import { createServer } from 'vite';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';

const w=Number(process.env.FILM_W??1280),h=Number(process.env.FILM_H??720);
const frames=Number(process.env.FILM_FRAMES??576);
const out=process.argv[2]??'test-results/film-silent.mp4';
const maxrate=process.env.FILM_MAXRATE;
const bitrateCap=maxrate?['-maxrate',maxrate,'-bufsize',maxrate]:[];
await mkdir('test-results',{recursive:true});
let s,b,ff;
try {
  s=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false}});await s.listen();
  b=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:1,reducedMotion:'reduce'});
  const errors=[];
  p.on('console',m=>{if(m.type()==='error'&&!m.location().url?.endsWith('favicon.ico'))errors.push(m.text().slice(0,1200));});
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(s.resolvedUrls.local[0]+'?record=1');
  await p.waitForFunction(()=>typeof globalThis.renderHhlFrame==='function',{timeout:45000});
  ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','24','-vcodec','mjpeg','-i','pipe:0','-an','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-preset','fast','-crf','19',...bitrateCap,'-threads','3','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-movflags','+faststart',out],{stdio:['pipe','inherit','inherit']});
  const exited=once(ff,'close');
  for(let i=0;i<frames;i++){
    const frame=await p.evaluate(t=>globalThis.renderHhlFrame(t),i/24);
    if(errors.length)throw new Error(errors.join('\n'));
    const q=Buffer.from(frame.slice(frame.indexOf(',')+1),'base64');
    if(!ff.stdin.write(q))await once(ff.stdin,'drain');
    if(i===0||(i+1)%48===0)console.log(`rendered ${i+1}/${frames}`);
  }
  ff.stdin.end();
  const [status]=await exited;
  if(status)throw new Error('FFmpeg exit '+status);
  console.log('Film geometry, shaders and frame capture complete.');
} finally {
  if(ff && ff.exitCode===null)ff.kill();
  await b?.close();await s?.close();
}
