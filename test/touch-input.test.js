import test from 'node:test';import assert from 'node:assert/strict';
import {stickInput} from '../src/core/input/touchMath.js';
import {TouchControls} from '../src/core/input/TouchControls.js';
import {BicycleMotion} from '../src/core/vehicle/BicycleMotion.js';

test('cần lái có deadzone và giới hạn khi kéo ra ngoài pad',()=>{assert.equal(stickInput(1,1,45).throttle,0);const input=stickInput(200,-200,45);assert.ok(Math.abs(Math.hypot(input.x,input.y)-45)<1e-9);assert.ok(input.throttle<=1&&input.steer>=-1);});
test('một ngón có thể vừa đạp vừa cua hoặc kéo xuống để lùi',()=>{const right=stickInput(30,-20,45);assert.ok(right.throttle>0&&right.steer<0);const left=stickInput(-45,0,45);assert.ok(left.throttle>0&&left.steer>0);const reverse=stickInput(0,45,45);assert.equal(reverse.throttle,-1);assert.equal(reverse.steer,0);});

test('TouchControls.bindCamera sets tabindex=-1 and focuses canvas/window on pointerdown',()=>{
  const prevDocument=globalThis.document;
  const prevWindow=globalThis.window;
  let canvasFocused=false;
  let windowFocused=false;
  const listeners=new Map();
  const attrs=new Map();
  const fakeCanvas={
    classList:{add(){},remove(){}},
    getAttribute(k){return attrs.has(k)?attrs.get(k):null;},
    setAttribute(k,v){attrs.set(k,String(v));},
    addEventListener(type,fn){
      if(!listeners.has(type)) listeners.set(type,[]);
      listeners.get(type).push(fn);
    },
    setPointerCapture(){},
    focus(){canvasFocused=true;},
  };
  globalThis.document={querySelector(sel){return sel==='#game'?fakeCanvas:null;},querySelectorAll(){return[];}};
  globalThis.window={focus(){windowFocused=true;}};
  try{
    const drag={active:false,x:0,y:0,yaw:0,pitch:0.38,zoom:1};
    new TouchControls(drag);
    assert.equal(attrs.get('tabindex'),'-1');
    let prevented=false;
    for(const fn of listeners.get('pointerdown')||[]){
      fn({pointerType:'mouse',button:0,pointerId:1,clientX:100,clientY:100,preventDefault(){prevented=true;}});
    }
    assert.equal(prevented,true);
    assert.equal(canvasFocused,true);
    assert.equal(windowFocused,true);
    assert.equal(drag.active,true);
  }finally{
    globalThis.document=prevDocument;
    globalThis.window=prevWindow;
  }
});

test('BicycleMotion moves character forward in both foot and bike modes when throttle is active',()=>{
  for(const mode of ['foot','bike']){
    const motion=new BicycleMotion(mode);
    let totalDist=0;
    for(let i=0;i<10;i++){
      const {dx,dz}=motion.step(0.05,1,0,false);
      totalDist+=Math.hypot(dx,dz);
    }
    assert.ok(totalDist>0.5,`Expected positive movement in ${mode} mode, got ${totalDist}`);
  }
});

