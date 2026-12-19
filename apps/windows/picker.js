const choose=index=>window.chooser.choose(index);
document.getElementById('cancel').onclick=()=>choose(-1);
document.addEventListener('keydown',e=>{if(e.key==='Escape')choose(-1)});
window.chooser.list().then(sources=>{
 for(const [i,source] of sources.entries()){
  const button=document.createElement('button'),preview=document.createElement('img');
  preview.src=source.image;preview.alt='';
  button.append(preview,source.name);button.title=source.name;
  button.onclick=()=>choose(i);
  document.querySelector('main').append(button);
 }
}).catch(()=>choose(-1));
