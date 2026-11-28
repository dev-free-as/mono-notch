'use strict';
const {randomUUID}=require('node:crypto');
class RemoteQueue{
 constructor({play,persist=()=>{},initial=[]}){this.play=play;this.persist=persist;this.items=initial.filter(x=>/^[A-F0-9]{16}$/i.test(x.track?.id)).slice(0,200);this.previous=null;this.busy=false;this.error=''}
 snapshot(){return {items:this.items,error:this.error}}
 save(){this.persist(this.items)}
 add(track,{next=false}={}){if(this.items.length>=200)throw Error('대기열은 200곡까지 추가할 수 있어요.');const item={id:randomUUID(),track};next?this.items.unshift(item):this.items.push(item);this.save();return item}
 remove(id){this.items=this.items.filter(x=>x.id!==id);this.save()}
 move(id,before){const i=this.items.findIndex(x=>x.id===id);if(i<0)throw Error('대기열에서 곡을 찾지 못했어요.');const [item]=this.items.splice(i,1);const at=this.items.findIndex(x=>x.id===before);this.items.splice(at<0?this.items.length:at,0,item);this.save()}
 clear(){this.items=[];this.error='';this.save()}
 async next(){if(this.busy||!this.items.length)return false;this.busy=true;try{const item=this.items[0];await this.play(item.track.id);this.items=this.items.filter(x=>x.id!==item.id);this.previous=null;this.error='';this.save();return true}catch(e){this.error=e.message;throw e}finally{this.busy=false}}
 async observe(track){const prev=this.previous;this.previous=track&&{...track};if(this.busy||!prev?.playing||!this.items.length||prev.duration<=0||prev.position<prev.duration-3)return;if(track?.id===prev.id)return;await this.next()}
}
module.exports={RemoteQueue};
