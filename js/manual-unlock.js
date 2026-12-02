import {TOTAL} from './color-map.js';
import {CSS_COLORS_BY_ID} from '../data/css-colors.js';
import {t} from './i18n.js';
export function* adjacent(id) {
  for (const shift of [0,8,16]) {
    const v=(id>>>shift)&255, step=1<<shift;
    if(v>0) yield id-step;
    if(v<255) yield id+step;
  }
}
export function bracketed(manager,id) {
  if(manager.has(id)) return false;
  for(const shift of [0,8,16]) {
    const v=(id>>>shift)&255, step=1<<shift;
    if(v>0 && v<255 && manager.has(id-step) && manager.has(id+step)) return true;
  }
  return false;
}
export class ManualUnlock {
  constructor(game, navigation, saved={}) {
    this.game=game; this.manager=game.manager; this.navigation=navigation;
    this.state={used:Number.isInteger(saved?.used)&&saved.used>=0&&saved.used<=Math.floor(this.manager.count/61)?saved.used:0, discovered:saved?.discovered===true, target:Number.isInteger(saved?.target)&&saved.target>=0&&saved.target<TOTAL?saved.target:null};
    this.label=document.querySelector('#manual-credits'); this.dialog=document.querySelector('#manual-dialog');
    document.querySelector('#manual-close').onclick=()=>this.dialog.close();
    this.help=document.querySelector('#manual-help-extra');
    this.label.onclick=()=>{if(this.state.discovered&&!this.dialog.open)this.dialog.showModal();};
    navigation.viewport.addEventListener('pointerup',e=>{
      if(e.button!==0 || navigation.dragged || navigation.pointers.size) return;
      const p=navigation.point(e),id=navigation.colorAt(p.x,p.y);
      if(id!==null) this.acquire(id);
    });
    this.refresh();
  }
  get credits(){return Math.max(0,Math.floor((this.manager.count-this.state.used)/60)-this.state.used);}
  eligible(id){return bracketed(this.manager,id)&&!CSS_COLORS_BY_ID.has(id)&&!this.game.achievements.predict(id).some(d=>d.type!=='milestone');}
  refresh(){this.label.hidden=!this.state.discovered;this.help.hidden=!this.state.discovered;this.label.textContent=t('manualCredits',{n:this.credits.toLocaleString(this.game.getLanguage())});}
  mark(id){
    this.clearMark(); this.state.target=id;
    const element=document.createElement('span');element.className='manual-ring';element.setAttribute('aria-hidden','true');
    this.marker={id,element};this.navigation.flashes.add(this.marker);this.navigation.viewport.append(element);this.navigation.focus(id);
  }
  clearMark(){if(this.marker){this.marker.element.remove();this.navigation.flashes.delete(this.marker);this.marker=null;}this.state.target=null;}
  unlockDiscoveryAchievement(){
    const achievement=this.game.achievements.unlockManualDiscovery();
    if(achievement){this.game.notifications.showAchievement(achievement);this.game.saveSettings();}
  }
  discover(id){this.state.discovered=true;this.refresh();this.mark(id);this.unlockDiscoveryAchievement();this.dialog.showModal();this.game.saveSettings();}
  async initialize(){
    if(this.state.discovered){this.unlockDiscoveryAchievement();if(this.state.target!==null&&this.eligible(this.state.target))this.mark(this.state.target);else this.clearMark();return;}
    for(let id=0;id<TOTAL;id++){
      if(this.manager.has(id))for(const n of adjacent(id))if(this.eligible(n)){this.discover(n);return;}
      if(id%262144===0)await new Promise(r=>setTimeout(r,0));
    }
  }
  onAcquire(id){
    if(this.state.target===id)this.clearMark();
    if(!this.state.discovered){for(const n of adjacent(id))if(this.eligible(n)){this.discover(n);break;}}
  }
  acquire(id){
    if(!this.state.discovered||!this.credits||this.game.imageOpen||!this.eligible(id))return;
    if(this.manager.acquireSpecific(id)===null)return;
    this.state.used++;const achievements=this.game.achievements.acquire(id);
    this.game.renderer.drawColor(id);this.onAcquire(id);this.game.flash(id);this.game.notifications.show(id,true);
    for(const d of achievements)this.game.notifications.showAchievement(d);
    this.game.updateUI();this.game.saveSettings();
    if(!this.manager.remainingCount)this.game.stop();
  }
}
