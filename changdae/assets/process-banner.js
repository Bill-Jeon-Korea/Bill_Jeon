(() => {
  const banner = document.querySelector('.process-banner');
  if (!banner) return;
  const svg = banner.querySelector('svg');
  const bend = svg.querySelector('.bend-scene');
  const cut = svg.querySelector('.cut-scene');
  const bendPaths = svg.querySelectorAll('.bend-pipe path');
  const end = svg.querySelector('.bend-end');
  const saw = svg.querySelector('.saw-assembly');
  const spin = svg.querySelector('.saw-spin');
  const right = svg.querySelector('.cut-right');
  const sparks = svg.querySelector('.sparks');
  const control = banner.querySelector('.process-control');
  const status = banner.querySelector('.process-status strong');
  const progress = banner.querySelector('.process-progress span');
  const ko = document.documentElement.lang === 'ko';
  const words = ko
    ? {bend:'파이프 벤딩', cut:'파이프 컷팅', pause:'일시정지', play:'재생'}
    : {bend:'Pipe bending', cut:'Pipe cutting', pause:'Pause', play:'Play'};
  const clamp = x => Math.max(0, Math.min(1, x));
  const ease = x => { x=clamp(x); return x*x*(3-2*x); };
  const ns = 'http://www.w3.org/2000/svg';
  const teeth = [];
  for (let i=0; i<144; i++) {
    const a=i*Math.PI*2/144;
    const r=[46,49,49,45][i%4];
    teeth.push((Math.cos(a)*r).toFixed(2)+','+(Math.sin(a)*r).toFixed(2));
  }
  svg.querySelector('.saw-teeth').setAttribute('points',teeth.join(' '));
  const rays = [];
  for (let i=0;i<12;i++) {
    const line=document.createElementNS(ns,'line');
    sparks.appendChild(line); rays.push(line);
  }
  function draw(time) {
    const t=time%10;
    const mix=ease((t-4.65)/.55)*(1-ease((t-9.65)/.35));
    bend.setAttribute('opacity',String(1-mix));
    cut.setAttribute('opacity',String(mix));
    const angle=ease((t-.45)/3.15)*Math.PI/2;
    const r=83, startX=230, y=246;
    const ax=startX+r*Math.sin(angle);
    const ay=y-r*(1-Math.cos(angle));
    const remaining=320-135-r*angle;
    const ex=ax+remaining*Math.cos(angle);
    const ey=ay-remaining*Math.sin(angle);
    const arc=angle>.0001 ? ' A83 83 0 0 0 '+ax.toFixed(2)+' '+ay.toFixed(2) : '';
    const d='M95 246 H230'+arc+' L'+ex.toFixed(2)+' '+ey.toFixed(2);
    bendPaths.forEach(p=>p.setAttribute('d',d));
    end.setAttribute('transform','translate('+ex.toFixed(2)+' '+ey.toFixed(2)+') rotate('+(-angle*180/Math.PI).toFixed(2)+')');
    const descend=ease((t-5.45)/2.5)*(1-ease((t-8.45)/1.25));
    const sawY=84+100*descend;
    saw.setAttribute('transform','translate(300 '+sawY.toFixed(2)+')');
    spin.setAttribute('transform','rotate('+((t*420)%360).toFixed(1)+')');
    const separation=ease((t-7.9)/1.15);
    right.setAttribute('transform','translate('+(12*separation).toFixed(2)+' 0)');
    const sparkLevel=clamp((sawY-141)/30)*(1-ease((t-8.05)/.35))*mix;
    sparks.setAttribute('opacity',String(sparkLevel));
    rays.forEach((line,i)=>{
      const phase=(t*2.7+i*.173)%1;
      const a=.25+i*.225;
      const distance=8+phase*(20+(i%4)*5);
      const x=300+Math.cos(a)*distance;
      const y=215+Math.sin(a)*distance*.66;
      line.setAttribute('x1',x.toFixed(1));line.setAttribute('y1',y.toFixed(1));
      line.setAttribute('x2',(x+Math.cos(a)*5).toFixed(1));
      line.setAttribute('y2',(y+Math.sin(a)*4).toFixed(1));
    });
    const label=t<4.95 ? words.bend : words.cut;
    if (status.textContent!==label) status.textContent=label;
    progress.style.transform='scaleX('+(t/10).toFixed(4)+')';
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let playing=!reduced.matches, time=playing?0:3.7, last=null, frame=0;
  function tick(now) {
    if (!playing) return;
    if (last!==null) time=(time+Math.min((now-last)/1000,.1))%10;
    last=now;draw(time);frame=requestAnimationFrame(tick);
  }
  function updateControl() {
    control.textContent=playing ? words.pause : words.play;
    control.setAttribute('aria-label',playing ? words.pause : words.play);
    control.setAttribute('aria-pressed',String(!playing));
  }
  function setPlaying(value) {
    playing=value;last=null;cancelAnimationFrame(frame);updateControl();
    if (playing) frame=requestAnimationFrame(tick);
  }
  control.addEventListener('click',()=>setPlaying(!playing));
  reduced.addEventListener('change',e=>{
    if(e.matches){time=3.7;draw(time);setPlaying(false);}
  });
  document.addEventListener('visibilitychange',()=>{last=null;});
  draw(time);updateControl();
  if (playing) frame=requestAnimationFrame(tick);
})();
