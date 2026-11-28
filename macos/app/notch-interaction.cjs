'use strict';
// Expansion and click capture are separate. Compact UI always passes clicks through.
function controller({dwell=0,leave=140,slop=6}={}){
 let expanded=false,pendingAt=null,anchor=null,leftAt=null,manualUntil=0;
 function reset(){expanded=false;pendingAt=null;anchor=null;leftAt=null;manualUntil=0}
 function open(now){expanded=true;pendingAt=null;leftAt=null;manualUntil=now+2500}
 function step({now,trigger,inside,point,hover=true}){
  if(expanded){if(inside)leftAt=null;else if(now>=manualUntil){leftAt??=now;if(now-leftAt>=leave)reset()}}
  else if(trigger&&hover){if(!anchor||Math.hypot(point.x-anchor.x,point.y-anchor.y)>slop){anchor={...point};pendingAt=now}if(now-pendingAt>=dwell){expanded=true;leftAt=null}}
  else{pendingAt=null;anchor=null}
  return {expanded,interactive:expanded&&inside};
 }
 return {step,open,reset,get expanded(){return expanded}};
}
function hitRounded(area,bounds,point,radius=24,topRound=false){if(!area||!bounds||!point)return false;const x=point.x-bounds.x-area.x,y=point.y-bounds.y-area.y,w=area.width,h=area.height;if(x<0||y<0||x>w||y>h)return false;const r=Math.min(radius,w/2,h/2);if(y>h-r&&(x<r||x>w-r)){const cx=x<r?r:w-r;return (x-cx)**2+(y-(h-r))**2<=r*r}if(topRound&&y<r&&(x<r||x>w-r)){const cx=x<r?r:w-r;return (x-cx)**2+(y-r)**2<=r*r}return true}
module.exports={controller,hitRounded};
