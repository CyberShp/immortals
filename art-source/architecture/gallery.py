"""Browse the published orthographic sheets and their matching self-contained GLBs."""
from html import escape


def write_gallery(root,design,usage):
    sites=['m_palace','m_dorm_court','m_mountain_gate','m_watchtower','m_lotus_court',
           'm_herb_garden','m_array','m_ore_seam','m_quarry_shed','outer-east-court',
           'outer-south-arena','outer-south-dock','outer-east-bridge-assembly','outer-south-bridge-assembly']
    def sort(item):
        key,record=item
        if key in sites:
            return 0,sites.index(key)
        return (1 if 'children' in record else 2),record['label']
    cards=[]
    for key,record in sorted(design.assets.items(),key=sort):
        label=escape(record['label'])
        category='sites' if key in sites else 'assemblies' if 'children' in record else 'parts'
        cards.append(f'<article data-category="{category}"><a href="drawings/{key}.webp"><img loading="lazy" width="1296" height="534" src="drawings/{key}.webp" alt="{label}三视图"></a><div><h2>{label}</h2><small>{key} · 地图 {usage[key]} 件</small><p><a href="drawings/{key}.webp">打开三视图</a> · <a href="models/{key}.glb" download>GLB</a></p></div></article>')
    page="""<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>仙府建筑图册</title>
    <style>*{box-sizing:border-box}body{margin:0 auto;max-width:1660px;background:#edeee8;color:#283733;font:15px/1.5 system-ui,sans-serif;padding:clamp(18px,4vw,64px)}h1{margin:0;font-family:serif;font-size:clamp(29px,4vw,54px);font-weight:500;letter-spacing:.04em}header,.filters{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}header{border-bottom:1px solid #a9b4a7;padding-bottom:16px}h2{font:600 17px/1.5 serif;margin:0 0 2px}.filters{justify-content:flex-start;margin:20px 0}input,select{font:inherit;padding:7px 12px;border:1px solid #8c9c90;background:#f8f8f1;color:inherit;border-radius:4px}input{max-width:100%}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,380px),1fr));gap:16px}article{background:#fafaf5;border:1px solid #d1d6ca;overflow:hidden}article[hidden]{display:none}article img{display:block;width:100%;height:auto;border-bottom:1px solid #d6dacd}article div{padding:12px 15px}a{color:#335c50;text-underline-offset:3px}p{margin:6px 0 0}small{color:#65736d}</style>
    <header><h1>仙府建筑图册</h1><a href="references/supplied-map.png">查看原概念图</a></header>
    <div class="filters"><input type="search" placeholder="搜索建筑或构件" aria-label="搜索建筑或构件"><select aria-label="图纸类型"><option value="">全部图纸</option><option value="sites">地图各版块</option><option value="assemblies">组合模型</option><option value="parts">独立构件</option></select><output aria-live="polite"></output></div><main>"""
    script="""</main><script>
    const input=document.querySelector('input'), select=document.querySelector('select'), count=document.querySelector('output');
    const cards=Array.from(document.querySelectorAll('article'));
    function filter(){let visible=0;const term=input.value.trim().toLowerCase();for(const card of cards){
      card.hidden=Boolean((select.value && card.dataset.category!==select.value)||!card.textContent.toLowerCase().includes(term));if(!card.hidden)visible++;
    }count.textContent=visible+' 项';}input.addEventListener('input',filter);select.addEventListener('change',filter);filter();
    </script></html>"""
    (root/'index.html').write_text(page+''.join(cards)+script)
