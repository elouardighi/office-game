// Simple synthesized SFX (no external assets)
let ctx = null;
let enabled = true;
function ensure(){ if(!enabled) return null; if(!ctx) { const AC = window.AudioContext||window.webkitAudioContext; if(!AC) return null; ctx = new AC(); } if(ctx.state==='suspended') ctx.resume().catch(()=>{}); return ctx; }
function beep({freq=440,dur=0.08,type='sine',vol=0.03,slide=0}={}){
  const c=ensure(); if(!c) return;
  const o=c.createOscillator(); const g=c.createGain();
  o.type=type; o.frequency.setValueAtTime(freq,c.currentTime);
  if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(40,freq+slide), c.currentTime+dur);
  g.gain.setValueAtTime(0.0001,c.currentTime); g.gain.exponentialRampToValueAtTime(vol,c.currentTime+0.01); g.gain.exponentialRampToValueAtTime(0.0001,c.currentTime+dur);
  o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime+dur+0.02);
}
export const SFX = {
  unlock(){ ensure(); },
  setEnabled(v){ enabled = !!v; },
  click(){ beep({freq:1200,dur:0.03,type:'square',vol:0.015}); },
  notify(){ beep({freq:880,dur:0.08,type:'sine',vol:0.03}); setTimeout(()=>beep({freq:1320,dur:0.1,type:'sine',vol:0.025}),90); },
  cash(){ beep({freq:660,dur:0.06,type:'triangle',vol:0.03}); setTimeout(()=>beep({freq:990,dur:0.12,type:'triangle',vol:0.03}),70); },
  error(){ beep({freq:180,dur:0.12,type:'sawtooth',vol:0.02,slide:-60}); },
  step(){ beep({freq:90+Math.random()*30,dur:0.02,type:'square',vol:0.008}); },
  phone(){ beep({freq:900,dur:0.06,type:'square',vol:0.015}); setTimeout(()=>beep({freq:700,dur:0.06,type:'square',vol:0.015}),80); },
};
