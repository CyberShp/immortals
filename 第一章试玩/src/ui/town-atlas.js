import { el } from './helpers.js';

// The map is a single survey painting. A pin marks a district, not an
// exact street coordinate; the local view remains the authority for feet.
const centres = {
  ridge:[347,207], heights:[825,185], sluice:[1353,260],
  north:[915,420], port:[178,720],
  west:[509,648], inner:[917,646], city:[1318,609],
};

export function makeAtlas(title, choose, close) {
  const home = el('strong');
  const prompt = el('span',{text:'点街区找路'});
  const canvas = el('canvas',{width:1672,height:941,'aria-hidden':'true'});
  const labels = el('div');
  const back = el('button',{type:'button',text:'收图  M',onClick:close,dataset:{testid:'atlas-close'}});
  const root = el('section',{
    className:'town-atlas',hidden:true,'aria-label':'江城舆图',dataset:{testid:'town-atlas'},
  },[canvas,labels,el('div',{className:'stamp'},[home,prompt]),el('div',{className:'options'},[back])]);
  function open(image, here, route) {
    const ctx=canvas.getContext('2d');
    ctx.drawImage(image,0,0,1672,941);
    labels.replaceChildren();
    home.textContent='身在'+title[here];
    const reset=()=>prompt.textContent='点街区找路';
    reset();
    for (const [area, [x,y]] of Object.entries(centres)) {
      const gate=route(area);
      const describe=()=>prompt.textContent=area===here?'看本区街路':gate?'先到'+gate.name:'路还不熟';
      labels.append(el('button',{
        type:'button', className:'atlas-pin', text:title[area],
        'aria-current':area===here?'location':null,
        style:{left:x/16.72+'%', top:y/9.41+'%'},
        dataset:{testid:'atlas-'+area},
        onMouseenter:describe,onMouseleave:reset,onFocus:describe,onBlur:reset,
        onClick:()=>choose(area,gate),
      }));
    }
    root.hidden=false;
    back.focus({preventScroll:true});
  }
  return {root,open};
}
