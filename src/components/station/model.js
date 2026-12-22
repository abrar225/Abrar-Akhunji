import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const shell = 0xc5e5f8, bone = 0xf7fbff, coal = 0x203a5b, black = 0x101f3d;
const blue = 0x6bafe6, steel = 0xaac7dd, slate = 0x174c76;

function panel(draw, w = 768, h = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function oscilloscope(ctx, w, h, kind) {
  ctx.fillStyle = '#101f3d';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#38556f';
  for (let i = 0; i < w; i += 32) {
    ctx.strokeRect(i, 0, 1, h);
    ctx.strokeRect(0, i, w, 1);
  }
  ctx.translate(w/2, h/2);
  ctx.strokeStyle = '#9cd2f4';
  ctx.lineWidth = 3;
  if (kind === 'scope') {
    for (const scale of [1, .58]) {
      ctx.beginPath();
      for (let x = -w/2; x <= w/2; x++) ctx.lineTo(x, Math.sin(x/37*scale) * 140 * scale);
      ctx.stroke();
    }
  } else {
    for (let r = 44; r < 250; r += 48) {
      ctx.beginPath();
      ctx.arc(0,0,r,0,Math.PI*2);
      ctx.stroke();
    }
    ctx.fillStyle = '#c0e1ff70';
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.arc(0,0,236,-1.2,-.3);
    ctx.fill();
    for (const [x,y] of [[152,-89],[-44,123],[66,-19]]) {
      ctx.fillStyle = '#f7fbff';
      ctx.fillRect(x,y,11,11);
    }
  }
}

// The same model supplies the real-time homepage and the static archive artwork.
export function buildInstrument(kind) {
  const body = new THREE.Group();
  const materials = new Map();
  function add(geometry, color, x, y, z, parent = body) {
    if (!materials.has(color)) materials.set(color, color.isTexture
      ? new THREE.MeshBasicMaterial({ map: color })
      : new THREE.MeshStandardMaterial({ color, roughness: color === steel ? .32 : .66, metalness: color === steel ? .35 : 0 }));
    const obj = new THREE.Mesh(geometry, materials.get(color));
    obj.position.set(x,y,z);
    parent.add(obj);
    return obj;
  }
  function box(x,y,z,w,h,d,c,r=.03,parent) {
    const shape = r ? new RoundedBoxGeometry(w,h,d,2,r) : new THREE.BoxGeometry(w,h,d);
    return add(shape,c,x,y,z,parent);
  }
  function wheel(x,y,z,r,d,c,parent) {
    const part = add(new THREE.CylinderGeometry(r,r,d,48),c,x,y,z,parent);
    part.rotation.x = Math.PI/2;
    return part;
  }
  function label(x,y,z,w,h,text,bg='#102c49',fg='#f7fbff') {
    const map = panel((ctx,width,height) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0,0,width,height);
      ctx.fillStyle = fg;
      ctx.font = 'bold 65px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(text, width/2, 70, width-24);
    },Math.round(100*w/h),100);
    return add(new THREE.PlaneGeometry(w,h),map,x,y,z);
  }
  function knob(x,y,z,r) {
    const dial = new THREE.Group();
    dial.position.set(x,y,z);
    body.add(dial);
    wheel(0,0,0,r*1.14,.04,black,dial);
    wheel(0,0,.09,r,.18,coal,dial);
    for (let i=0; i<28; i++) {
      const t = i*Math.PI/14;
      box(Math.sin(t)*r,Math.cos(t)*r,.1,.025,.025,.16,steel,0,dial);
    }
    wheel(0,0,.185,r*.91,.04,black,dial);
    box(0,r*.69,.21,.028,r*.5,.014,bone,0,dial);
    return dial;
  }
  function antenna(x,y,z) {
    const mast = new THREE.Group();
    mast.position.set(x,y,z);
    body.add(mast);
    mast.rotation.z = -.44;
    for (let i=0; i<3; i++) {
      const r = .038-i*.009;
      add(new THREE.CylinderGeometry(r,r,.46,12),steel,0,i*.44+.22,0,mast);
      add(new THREE.CylinderGeometry(r+.009,r+.009,.045,12),coal,0,i*.44,0,mast);
    }
    add(new THREE.SphereGeometry(.052,14,10),blue,0,1.32,0,mast);
    box(x,y,z,.28,.15,.26,coal);
  }
  function screen(x,y,z,w,h) {
    box(x,y,z,w+.32,h+.32,.15,coal,.07);
    box(x,y,z+.07,w+.15,h+.15,.1,black,.05);
    const map = panel((ctx,w,h)=>oscilloscope(ctx,w,h,kind));
    return add(new THREE.PlaneGeometry(w,h),map,x,y,z+.125);
  }
  if (kind === 'station' || kind === 'terminal' || kind === 'scope') {
    const station = kind === 'station';
    const color = kind === 'scope' ? slate : shell;
    box(0,0,-.14,4.12,2.64,1.76,color,.17);
    box(0,0,.5,4.16,2.65,.1,coal,.04);
    box(0,0,.67,4.2,2.69,.42,color,.14);
    box(-.49,.17,.88,2.97,2.07,.12,bone,.056);
    const crt = screen(-.49,.17,.956,2.53,1.66);
    for (let i=0; i<15; i++) box(2.061,.35,-.8+i*.073,.012,1.23,.042,coal,0);
    for (const x of [-1.56,1.56]) box(x,-1.36,0,.5,.18,1.19,coal,.06);
    box(1.47,0,.9,.96,2.4,.075,coal,.036);
    label(1.47,.994,.942,.79,.17,'IW / 09','#9cd2f4','#102c49');
    const dial = knob(1.47,.405,.955,.337);
    for(let i=0;i<3;i++) box(1.21+i*.256,-.202,.975,.18,.23,.135,i===0?blue:bone,.02);
    for(let i=0;i<7;i++) box(1.47,-.441-i*.092,.943,.71,.045,.02,black,0);
    label(-1.372,-1.043,.89,1.06,.18,'INFERENCE');
    for(let i=0;i<8;i++) box(-.582+i*.17,-1.04,.898,.128,.15,.091,i<2?blue:coal,.009);
    for(const x of [-1.9,1.9]) for(const y of [-1.18,1.18]) {
      wheel(x,y,.887,.042,.016,steel);
      box(x,y,.898,.05,.008,.01,black,0);
    }
    if(station) {
      // Rear plate, cooling fins and connectors are exposed during the scroll turn.
      box(0,0,-1.024,3.66,2.14,.046,coal,.04);
      for(let i=0;i<22;i++) box(-1.48+i*.14,.46,-1.063,.062,.66,.035,black,.015);
      for(let i=0;i<4;i++) {
        wheel(-1.37+i*.35,-.55,-1.08,.13,.075,steel);
        wheel(-1.37+i*.35,-.55,-1.119,.085,.08,black);
      }
      label(.81,-.53,-1.06,1.42,.32,'IW / SIGNAL 09').rotation.y=Math.PI;
      antenna(1.56,1.32,-.57);
      box(-.44,1.369,-.14,2.5,.12,.55,coal,.055);
      const roller = wheel(-.44,1.42,-.11,.093,2.24,black);
      roller.rotation.z = Math.PI/2;
      const paper = new THREE.Group();
      body.add(paper);
      paper.position.set(-.44,1.421,-.12);
      paper.rotation.x = -.32;
      box(0,.44,0,1.95,.88,.022,bone,0,paper);
      for (let i=0;i<17;i++) {
        const h = .12+.24*(.5+.5*Math.sin(i*1.32));
        box(-.8+i*.1,.15+h/2,.016,.066,h,.005,i===11?blue:coal,0,paper);
      }
      for(let i=0;i<2;i++) box(-.19,.686-i*.092,.017,1.26-i*.35,.032,.004,coal,0,paper);
      return {body, crt, dial, roller, paper};
    }
  } else if (kind === 'tape') {
    box(0,0,0,3.7,2.6,.88,shell,.14);
    box(0,0,.43,3.49,2.37,.12,coal,.05);
    for (const x of [-.85,.85]) {
      wheel(x,.25,.53,.795,.14,black);
      wheel(x,.25,.62,.74,.09,steel);
      wheel(x,.25,.68,.223,.1,coal);
      wheel(x,.25,.75,.11,.06,blue);
      for(let i=0;i<6;i++) wheel(x+Math.cos(i*Math.PI/3)*.47,.25+Math.sin(i*Math.PI/3)*.47,.676,.19,.012,black);
    }
    for (let i=0;i<6;i++) box(-1.25+i*.28,-.86,.54,.23,.29,.16,i===0?blue:bone);
    label(1,-.86,.51,.92,.16,'TAPE 04');
  } else if(kind==='memory') {
    box(0,0,0,4.55,1.91,.11,slate);
    for(let i=0;i<39;i++) if (i!==14) box(-2.09+i*.11,-.81,.05,.079,.283,.05,0xaac7dd,0);
    for(let i=0;i<8;i++) {
      const x=-1.85+i*.53;
      box(x,.11,.11,.46,1.06,.12,coal);
      for(let j=0;j<6;j++) box(x-.165+j*.065,.646,.06,.036,.13,.03,steel,0);
    }
    label(.76,.099,.18,1.92,.55,'IW • KV 128','#edf6fc','#102c49');
  } else if(kind==='keyboard') {
    box(0,0,0,4.72,1.99,.41,shell,.117);
    box(0,0,.18,4.46,1.72,.098,black);
    for(let j=0;j<5;j++) for(let i=0;i<14;i++) {
      if(j===4 && i>3 && i<10) continue;
      const space = j===4 && i===3;
      box(-1.995+i*.307+(space?.921:0),.64-j*.32,.29,space?2.13:.285,.292,.264,!i&&!j?blue:i>10?slate:bone,.045);
    }
    body.rotation.x=-.26;
  } else if(kind==='radar') {
    box(0,0,0,3.55,2.78,1.1,coal,.18);
    wheel(-.42,0,.57,1.32,.19,steel);
    wheel(-.42,0,.705,1.23,.18,black);
    add(new THREE.CircleGeometry(1.15,64),panel((ctx,w,h)=>oscilloscope(ctx,w,h,kind),512,512),-.42,0,.81);
    knob(1.23,.52,.63,.315);
    knob(1.23,-.35,.63,.25);
    label(1.23,-1,.56,.8,.17,'RADAR','#9cd2f4');
  } else {
    box(0,0,0,3.24,2,1.13,blue,.165);
    box(-.47,0,.575,1.86,1.72,.12,coal,.08);
    for(let i=0;i<13;i++) box(-.47,.716-i*.12,.65,1.72,.06,.06,black);
    knob(.99,.285,.59,.413);
    label(.99,-.5,.57,.82,.21,'FM / AM');
    antenna(.88,.99,0);
  }
  return {body};
}

export function createStudio(canvas,kind) {
  const renderer = new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32,1,.1,50);
  const model = buildInstrument(kind);
  const key = new THREE.DirectionalLight(0xf7fbff,2.5);
  key.position.set(-3,5,4);
  const rim = new THREE.DirectionalLight(0xc5e5f8,1.7);
  rim.position.set(1,3,-2);
  const turntable = new THREE.Group();
  turntable.add(model.body);
  scene.add(turntable,key,rim,new THREE.HemisphereLight(0xf7fbff,0x6bafe6,1.12));
  camera.position.z = kind==='station'?9.3:8.25;
  model.body.rotation.y = -.41;
  model.body.rotation.x += .235;
  model.body.rotation.z = -.065;
  model.body.position.y = kind==='station'?-.35:kind==='receiver'?-.36:0;
  function size(w,h) {
    renderer.setSize(w,h,false);
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
  }
  function dispose(){
    scene.traverse(obj=>{
      if (!obj.isMesh) return;
      obj.geometry.dispose();
      obj.material.map?.dispose();
      obj.material.dispose();
    });
    renderer.dispose();
  }
  return {...model, turntable, size, dispose, camera, render:()=>renderer.render(scene,camera)};
}
