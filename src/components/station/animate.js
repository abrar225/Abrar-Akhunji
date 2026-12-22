import { gsap } from 'gsap';
import { createStudio } from './model';

export function startStation(canvas, onFailure) {
  const {render, size, dispose, camera, body, turntable, crt, roller, paper, dial} = createStudio(canvas, 'station');
  // Leave space around the model for the lens push without cropping the housing.
  camera.zoom = 1/1.4;
  camera.updateProjectionMatrix();
  const display = crt.material.map;
  const standby = document.createElement('canvas');
  standby.width = display.image.width;
  standby.height = display.image.height;
  standby.getContext('2d').drawImage(display.image,0,0);
  const ctx = display.image.getContext('2d');
  ctx.resetTransform();
  let active = true, frame = 0, signal, tune, sequence;
  const paint = () => {
    if (active && !frame && !document.hidden) frame = requestAnimationFrame(() => {
      frame = 0;
      render();
    });
  };
  const resize = new ResizeObserver(() => {
    const ratio = Math.min(1.35,window.devicePixelRatio);
    if (!canvas.clientWidth) return;
    size(Math.round(canvas.clientWidth*ratio),Math.round(canvas.clientHeight*ratio));
    paint();
  });
  const watch = new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting;
    if (active) paint();
  });
  resize.observe(canvas);
  watch.observe(canvas);
  document.addEventListener('visibilitychange',paint);
  canvas.addEventListener('webglcontextlost',onFailure);
  const aim = {x:0,y:0};
  let progress = 0, tilt;
  function pose() {
    const arc = Math.sin(progress*Math.PI);
    turntable.rotation.y = progress*(2*Math.PI+.41) + aim.x*(1-progress);
    turntable.rotation.x = -progress*.235 + aim.y*(1-progress);
    turntable.rotation.z = arc*.21 + progress*.065;
    turntable.position.z = 1.65*progress*progress-arc*1.75;
    turntable.position.x = progress*.49;
    turntable.position.y = progress*.16;
    paint();
  }
  return {
    scrub(p) {
      progress=p;
      pose();
    },
    tilt(x,y) {
      tilt?.kill();
      tilt=gsap.to(aim,{x:gsap.utils.clamp(-1.1,1.1,x*.64),y:y*.45,duration:.55,ease:'power3.out',onUpdate:pose});
    },
    setReport(post,index) {
      tune?.kill();
      tune = gsap.to(dial.rotation,{z:-index*1.12,duration:.48,ease:'back.out(1.6)',onUpdate:paint});
      if (signal) signal.onload = null;
      const image = new Image();
      signal = image;
      ctx.drawImage(standby,0,0);
      display.needsUpdate = true;
      paint();
      if (!post.heroImage?.startsWith('/')) return;
      image.onload = () => {
        const {width:w,height:h} = display.image;
        ctx.fillStyle = '#102c49';
        ctx.fillRect(0,0,w,h);
        const scale = Math.min(w/image.width,h/image.height);
        ctx.drawImage(image,(w-image.width*scale)/2,(h-image.height*scale)/2,image.width*scale,image.height*scale);
        ctx.fillStyle = '#6bafe626';
        ctx.fillRect(0,0,w,h);
        ctx.fillStyle = '#0003';
        for(let i=0;i<h;i+=5) ctx.fillRect(0,i,w,2);
        display.needsUpdate = true;
        paint();
      };
      image.src = post.heroImage;
    },
    play(elapsed) {
      sequence?.kill();
      sequence = gsap.timeline({onUpdate:paint,defaults:{ease:'power3.inOut'}})
        .fromTo(body.position,{y:-.8},{y:-.35,duration:1.24},1.15)
        .fromTo(body.rotation,{y:.94,z:.2},{y:-.41,z:-.065,duration:1.95},1.15)
        .fromTo(camera.position,{z:10.7,x:1.2},{z:7.65,x:-.32,duration:1.41},1.35)
        .fromTo(crt.material.color,{r:0,g:0,b:0},{r:1,g:1,b:1,duration:.4},2.6)
        .fromTo(dial.rotation,{z:2.3},{z:0,duration:.69},2.1)
        .to(camera.position,{z:9.3,x:0,duration:1.56},3)
        .fromTo(roller.rotation,{x:0},{x:Math.PI*3,duration:.93},3.35)
        .fromTo(paper.scale,{y:.001},{y:1,duration:1.08,ease:'steps(16)'},3.35);
      sequence.time(elapsed);
    },
    finish() { sequence?.progress(1); paint(); },
    destroy() {
      if(signal) signal.onload = null;
      sequence?.kill();
      tune?.kill();
      tilt?.kill();
      watch.disconnect();
      resize.disconnect();
      document.removeEventListener('visibilitychange',paint);
      canvas.removeEventListener('webglcontextlost',onFailure);
      cancelAnimationFrame(frame);
      dispose();
    }
  };
}
