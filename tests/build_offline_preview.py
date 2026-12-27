"""Create an offline interactive copy of the current production build (no network needed)."""
from pathlib import Path
import json,base64,mimetypes,re
root=Path(__file__).resolve().parents[1]
dist=root/'dist'
html=(dist/'index.html').read_text()
js=next((dist/'assets').glob('index-*.js')).read_text()
css=next((dist/'assets').glob('index-*.css')).read_text()
worker=next((dist/'assets').glob('monteCarlo.worker-*.js'))
plotly=(dist/'plotly.min.js').read_text()
assets={}
for folder in [dist/'assets',dist/'models']:
 for p in folder.rglob('*'):
  if p.is_file() and p.suffix.lower() in ('.png','.jpg','.jpeg','.webp','.glb','.json') and ('v22' in str(p) or 'v21' in str(p) or 'v23' in str(p) or 'V23' in str(p) or 'v24' in str(p) or 'V24' in str(p)):
   assets[p.relative_to(dist).as_posix()]=[mimetypes.guess_type(p)[0] or 'application/octet-stream',base64.b64encode(p.read_bytes()).decode()]
assets['assets/'+worker.name]=['text/javascript',base64.b64encode(worker.read_bytes()).decode()]
bootstrap=f"""
const payload={json.dumps(assets,separators=(',',':'))};
const cache=new Map();
window.__offlineAsset=function(v){{
 const url=String(v);
 const match=Object.keys(payload).find(k=>url===k||url.endsWith('/'+k)||url==='./'+k);
 if(!match)return v;
 if(!cache.has(match)){{
  const [mime,b64]=payload[match];
  const a=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
  cache.set(match,URL.createObjectURL(new Blob([a],{{type:mime}})));
 }}
 return cache.get(match);
}};
const originalFetch=window.fetch.bind(window);
window.fetch=(resource,init)=>{{
 if(resource instanceof Request){{
  const mapped=window.__offlineAsset(resource.url);
  return originalFetch(mapped===resource.url?resource:mapped,init);
 }}
 return originalFetch(window.__offlineAsset(resource),init);
}};
const imageSrc=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
Object.defineProperty(HTMLImageElement.prototype,'src',{{...imageSrc,set(v){{imageSrc.set.call(this,window.__offlineAsset(v));}}}});
"""
# Worker references must resolve to pre-embedded Blob URL when running the inline module.
js=re.sub(r'new URL\(""\+new URL\("monteCarlo\.worker-[^"]+\.js",import\.meta\.url\)\.href,import\.meta\.url\)', 'window.__offlineAsset("assets/'+worker.name+'")',js)
def safe_script(s):return re.sub(r'</script',r'<\\/script',s,flags=re.I)
html=re.sub(r'<script src="./plotly.min.js"></script>',lambda _: '<script>'+safe_script(plotly)+'</script><script>'+safe_script(bootstrap)+'</script>',html)
html=re.sub(r'<script type="module" crossorigin src="[^"]+"></script>',lambda _: '<script type="module">'+safe_script(js)+'</script>',html)
html=re.sub(r'<link rel="stylesheet" crossorigin href="[^"]+">',lambda _: '<style>'+css+'</style>',html)
out=root/'BowlingLab_V25.html';out.write_text(html)
print(out,round(out.stat().st_size/1e6,1),'MB',len(assets),'embedded resources')
