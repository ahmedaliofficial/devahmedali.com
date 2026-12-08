/**
 * Regenerate the silent portfolio reel from existing, credited project imagery.
 * Requires local Chrome, @playwright/test and ffmpeg (FFMPEG_PATH or PATH).
 * Python's imageio_ffmpeg installation is supported as a local fallback.
 * No remote images or footage are used. See design-assets/README.md for provenance.
 */
import { chromium } from '@playwright/test'
import { readFile, mkdir, writeFile, stat } from 'node:fs/promises'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'

const WIDTH = 1280
const HEIGHT = 720
const FPS = 24
const DURATION = 15
let ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg'
try { execFileSync(ffmpeg, ['-version'], { stdio: 'ignore' }) }
catch { ffmpeg = execFileSync('python', ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())'], { encoding: 'utf8' }).trim() }

await mkdir('public/media', { recursive: true })
await mkdir('test-results/reel', { recursive: true })
const files = ['trackhrs-mockup', 'trackhrs-board', 'agentx-mockup', 'agentx-workflow-mockup', 'hysab-official']
const assets = Object.fromEntries(await Promise.all(files.map(async name => [name, 'data:image/webp;base64,' + (await readFile(`public/images/work/${name}.webp`)).toString('base64')])))
const html = `<!doctype html><html><head><style>
*{box-sizing:border-box}html,body{margin:0;width:1280px;height:720px;overflow:hidden;background:#e8eaf3;font-family:Arial,Helvetica,sans-serif;color:#15171e}
.scene{position:absolute;inset:0;overflow:hidden;will-change:transform;display:none}.label{position:absolute;left:54px;top:42px;font-size:15px;letter-spacing:1.5px;text-transform:uppercase}.number{position:absolute;right:54px;top:42px;font-size:15px;letter-spacing:1.5px}.copy{position:absolute;left:54px;top:150px;width:420px;z-index:2}.copy h1{font-size:82px;font-weight:400;letter-spacing:-5px;line-height:.99;margin:0 0 24px}.copy p{font-size:20px;line-height:1.45;max-width:320px;margin:0}.role{position:absolute;left:54px;bottom:50px;font-size:14px;letter-spacing:.4px}.disclosure{position:absolute;right:36px;bottom:23px;font-size:12px;z-index:10;opacity:.7}.art{position:absolute;will-change:transform}.bar{position:absolute;left:54px;right:54px;bottom:28px;height:2px;background:currentColor;opacity:.2}.plus{position:absolute;right:54px;bottom:48px;font-size:34px;font-weight:300}
#s0{background:#e4eafe}.track-img{width:930px;height:620px;object-fit:cover;left:440px;top:100px;border-radius:12px;box-shadow:0 30px 50px #23377118}.project-name{display:block;font-size:26px;letter-spacing:-1px;margin-bottom:36px}
#s1{background:#172938;color:#fff}.detail-title{position:absolute;left:54px;top:99px;font-size:58px;font-weight:400;letter-spacing:-2px;margin:0;z-index:2}.board-img{width:1170px;left:110px;top:222px;border-radius:14px;box-shadow:0 18px 40px #0004}.detail-tag{position:absolute;left:54px;bottom:38px;padding:11px 16px;background:#172938;color:#fff;border-radius:4px;font-size:14px;z-index:4}.detail-meta{position:absolute;right:54px;top:122px;width:265px;font-size:17px;line-height:1.4;opacity:.75}
#s2{background:#ded8f2;color:#242038}.agent-img{width:940px;left:437px;top:94px;border-radius:12px;box-shadow:0 30px 70px #32226620}.purple-line{position:absolute;width:490px;height:490px;left:-300px;top:360px;border:2px solid #a194c5;border-radius:50%}
#s3{background:#19171f;color:#f0ebfb}.workflow-img{width:1180px;left:100px;top:205px;border-radius:14px;box-shadow:0 30px 70px #0004}
#s4{background:#dbe7dc;color:#133d31}.finance-img{height:750px;right:75px;top:-6px;filter:drop-shadow(10px 22px 16px #1c412522)}#s4 .copy{width:500px;top:153px}#s4 .copy h1{font-size:84px}#s4 .project-name{font-size:27px}.fin-circle{position:absolute;width:650px;height:650px;border:1px solid #aecbb8;border-radius:50%;right:-220px;top:10px}
#s5{background:#1b1d25;color:#f3f3f8}.montage-title{position:absolute;left:54px;top:104px;font-size:95px;font-weight:400;line-height:.96;letter-spacing:-5px;margin:0;z-index:4}.montage-note{position:absolute;right:60px;top:140px;font-size:22px;width:360px;line-height:1.4;color:#bfc1d1}.cards{position:absolute;left:54px;right:54px;top:340px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:24px}.card{position:relative;height:260px;background:#e3eafa;border-radius:8px;overflow:hidden}.card img{width:100%;height:100%;object-fit:cover}.card:nth-child(3){background:#dbe7dc}.card:nth-child(3) img{object-fit:contain;height:310px}.card-caption{position:absolute;left:0;right:0;bottom:0;padding:24px 20px 14px;color:#fff;background:linear-gradient(transparent,#111827e8);font-size:21px;letter-spacing:-.6px}.credit{position:absolute;bottom:52px;left:54px;font-size:14px;color:#babdcd}.signature{position:absolute;right:54px;bottom:52px;font-size:18px;letter-spacing:-.5px}
</style></head><body>
<section class="scene" id="s0"><div class="label">Selected work / Ahmed Ali</div><div class="number">01 — SAAS</div><div class="copy"><span class="project-name">TrackHRS</span><h1>Everything.<br>Connected.</h1><p>Projects, clients, time and people.<br>One considered workspace.</p></div><img class="art track-img" src="${assets['trackhrs-mockup']}"/><div class="role">Product engineering & architecture</div><div class="disclosure">Product mockup · Demo workspace</div></section>
<section class="scene" id="s1"><div class="label">TrackHRS / Inside the product</div><div class="number">WORK, IN VIEW</div><h1 class="detail-title">From a task to the bigger picture.</h1><img class="art board-img" src="${assets['trackhrs-board']}"/><div class="detail-tag">Project board · Documentation capture · Demo workspace</div></section>
<section class="scene" id="s2"><div class="purple-line"></div><div class="label">Selected work / Ahmed Ali</div><div class="number">02 — AI</div><div class="copy"><span class="project-name">AgentX</span><h1>Thought.<br>Built.<br>Refined.</h1><p>A conversation becomes<br>something you can use.</p></div><img class="art agent-img" src="${assets['agentx-mockup']}"/><div class="role">AI platform engineering & integrations</div><div class="disclosure">Product mockup · Demo content</div></section>
<section class="scene" id="s3"><div class="label">AgentX / Inside the product</div><div class="number">PROMPT TO PREVIEW</div><h1 class="detail-title">An idea. A working next step.</h1><img class="art workflow-img" src="${assets['agentx-workflow-mockup']}"/><div class="detail-tag" style="background:#19171f">Code, previews & agent workflows · Product mockup</div></section>
<section class="scene" id="s4"><div class="fin-circle"></div><div class="label">Selected work / Ahmed Ali</div><div class="number">03 — FINTECH</div><div class="copy"><span class="project-name">Hysab Kytab</span><h1>Complex data.<br>Clearer<br>experiences.</h1></div><img class="art finance-img" src="${assets['hysab-official']}"/><div class="role">Backend architecture & distributed systems</div><div class="disclosure">Official Hysab Kytab product artwork</div></section>
<section class="scene" id="s5"><div class="label">A selection of product work</div><div class="number">WEB / AI / SYSTEMS</div><h1 class="montage-title">Different ideas.<br>Real possibilities.</h1><div class="cards"><div class="card"><img src="${assets['trackhrs-mockup']}"/><div class="card-caption">TrackHRS</div></div><div class="card"><img src="${assets['agentx-mockup']}"/><div class="card-caption">AgentX</div></div><div class="card"><img src="${assets['hysab-official']}"/><div class="card-caption">Hysab Kytab</div></div></div><div class="credit">Project mockups & official product artwork</div><div class="signature">Ahmed Ali ↗</div></section>
<script>
const starts=[0,2.7,4.8,7.4,9.2,12];const durations=[2.7,2.1,2.6,1.8,2.8,3];const ease=x=>1-Math.pow(1-x,3);window.frameAt=function(t){let active=starts.findLastIndex(v=>t>=v);document.querySelectorAll('.scene').forEach((el,i)=>{el.style.display=i===active||i===active-1?'block':'none';el.style.zIndex=i;el.style.transform='translateX(0px)'});const el=document.querySelector('#s'+active);const age=t-starts[active];const p=age/durations[active];const tr=active>0?ease(Math.min(age/.34,1)):1;el.style.transform='translateX('+((1-tr)*1280)+'px)';if(active>0)document.querySelector('#s'+(active-1)).style.transform='translateX('+(-tr*130)+'px)';const art=el.querySelector('.art');if(art){let x=0,y=0,s=1.02+p*.07,r=0;if(active===0){x=-p*45;y=-p*9;r=-2+p*2}if(active===1){x=-p*48;y=-p*72;s=1.04+p*.07}if(active===2){x=-p*48;y=-p*6;r=1.8-p*1.8}if(active===3){x=-p*42;y=-p*78;s=1.06+p*.07}if(active===4){x=-p*18;y=p*12;r=-2+p*3;s=1.03+p*.035}art.style.transform='translate('+x+'px,'+y+'px) scale('+s+') rotate('+r+'deg)'}if(active===5){el.querySelectorAll('.card').forEach((card,i)=>{const cp=ease(Math.min(Math.max((age-.18-i*.1)/.8,0),1));card.style.transform='translateY('+((1-cp)*150)+'px)';card.style.opacity=cp});}return active};frameAt(0)
</script></body></html>`

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 })
await page.setContent(html)
await page.evaluate(() => Promise.all([...document.images].map(image => image.decode())))
const encoder = spawn(ffmpeg, ['-hide_banner','-loglevel','warning','-y','-f','image2pipe','-vcodec','mjpeg','-framerate',String(FPS),'-i','pipe:0','-an','-c:v','libx264','-preset','medium','-crf','23','-maxrate','1500k','-bufsize','3000k','-vf','scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p','-pix_fmt','yuv420p','-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart','-g','24','public/media/selected-work-reel.mp4'], { stdio: ['pipe','ignore','pipe'] })
let encodeLog = ''
encoder.stderr.on('data', chunk => { encodeLog += chunk })
encoder.on('error', error => { throw error })
const done = once(encoder,'close')
try {
  for(let frame=0;frame<FPS*DURATION;frame++) {
    await page.evaluate(time => window.frameAt(time),frame/FPS)
    const jpg=await page.screenshot({type:'jpeg',quality:94})
    if(!encoder.stdin.write(jpg))await once(encoder.stdin,'drain')
    if(frame%72===0)console.log(`Rendered ${frame}/${FPS*DURATION} frames`)
  }
  await page.evaluate(() => window.frameAt(13.6))
  await page.screenshot({path:'test-results/reel/poster.png'})
  for(const time of [1.4,3.8,6,8.3,10.7]) {
    await page.evaluate(t=>window.frameAt(t),time)
    await page.screenshot({path:`test-results/reel/frame-${time}.png`})
  }
  encoder.stdin.end()
  const [code]=await done
  if(code!==0)throw Error(`ffmpeg failed (${code}): ${encodeLog}`)
  execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-y','-i','test-results/reel/poster.png','-c:v','libwebp','-quality','84','public/media/selected-work-reel.webp'])
  const info={duration:DURATION,width:WIDTH,height:HEIGHT,fps:FPS,codec:'H.264',pixelFormat:'yuv420p',audio:false,videoBytes:(await stat('public/media/selected-work-reel.mp4')).size,posterBytes:(await stat('public/media/selected-work-reel.webp')).size,sources:files.map(name=>`public/images/work/${name}.webp`)}
  await writeFile('test-results/reel/render-info.json',JSON.stringify(info,null,2))
  console.log(JSON.stringify(info))
} finally { await browser.close(); if(encoder.exitCode===null)encoder.kill() }
