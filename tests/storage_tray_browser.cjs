const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright-core');
const source=fs.readFileSync('src/game-ui.js','utf8');
const storage=source.slice(source.indexOf('  let layoutStorageOpen='),source.indexOf('  const volumeLabel='));
const markup=fs.readFileSync('src/game-body.html','utf8');
const style=['src/game-ui.css','src/mobile-ui.css'].map(p=>fs.readFileSync(p,'utf8')).join('\n');

test('edit Storage stacks items, expands upwards, and scrolls after three rows',async()=>{
  const browser=await chromium.launch({headless:true});
  try{
    for(const viewport of [{width:1280,height:800},{width:390,height:640},{width:844,height:390}]){
      const page=await browser.newPage({viewport});
      const trayMarkup=markup.slice(markup.indexOf('<section class="edit-workbench"'),markup.indexOf('<aside id="layoutPicker"'));
      assert(trayMarkup.includes('storedTray'));
      await page.setContent('<style>'+style+' .probe{container:village-ui / size;height:100dvh;display:grid;grid-template-rows:1fr auto auto} .probe .edit-workbench{align-self:end;}</style><div class="probe">'+trayMarkup+'</div>');
      await page.evaluate(storage=>{
        const types=Object.fromEntries(Array.from({length:40},(_,i)=>['kind'+i,{name:'Tower '+i}]));
        let items=Array.from({length:40},(_,i)=>({id:'id'+i,type:'kind'+i,l:1}));
        items.splice(1,0,{id:'same',type:'kind0',l:1},{id:'different-level',type:'kind0',l:2});
        Object.assign(window,{types,items});
        const el=id=>document.getElementById(id),canvas=document.createElement('canvas');
        const esc=s=>String(s),modelImage=()=>'<img alt="">';
        const setSurfaceVisible=(node,visible)=>{node.hidden=!visible;node.inert=!visible;};
        let editSignature='',placement=null;
        const isQuickLayoutTool=()=>false;const A={editPaths(){}},updateLayoutPicker=()=>{},positionSpot=()=>{},hydrateModels=()=>{};
        const editInfo=()=>({active:true,stored:items,unplaced:0});
        const bindActions=tray=>{
          for(const button of tray.querySelectorAll('[data-ui-action="restore"]'))button.onclick=()=>{
            const index=items.findIndex(item=>item.id===button.dataset.uiArg);
            if(index>=0)items.splice(index,1);
            window.updateEditToolbar();
          };
        };
        eval(storage+'\nwindow.updateEditToolbar=updateEditToolbar;window.toggleLayoutStorage=toggleLayoutStorage;');
        updateEditToolbar();
        el('layoutStorage').onclick=toggleLayoutStorage;
      },storage);
      await page.locator('#layoutStorage').click();
      const geometry=()=>page.evaluate(()=>{
        const tray=document.getElementById('storedTray'),list=document.getElementById('storedItems');
        const [card,...cards]=[...list.querySelectorAll('.stored-item')];
        return {y:tray.getBoundingClientRect().top,bottom:tray.getBoundingClientRect().bottom,height:list.clientHeight,
          row:card.offsetHeight,gap:parseFloat(getComputedStyle(list).rowGap),content:list.scrollHeight,
          nextTab:cards.find(c=>c.offsetTop!==card.offsetTop)?.tabIndex};
      });
      assert.equal(await page.locator('.stored-item').count(),41);
      assert.match(await page.locator('.stored-item').first().getAttribute('aria-label'),/2 in storage/);
      const compact=await geometry();
      assert.equal(compact.height,compact.row);
      assert.equal(compact.nextTab,-1);
      await page.getByRole('button',{name:'Expand',exact:true}).click();
      const expanded=await geometry();
      assert(Math.abs(expanded.height-(3*expanded.row+2*expanded.gap))<=2);
      assert(expanded.y<compact.y);
      assert(Math.abs(expanded.bottom-compact.bottom)<=1);
      assert(expanded.content>expanded.height);
      assert.equal(expanded.nextTab,0);
      await page.locator('.stored-item').first().click();
      assert.equal(await page.locator('.stored-item').first().getAttribute('data-ui-arg'),'same');
      assert.equal(await page.locator('.stored-item').nth(1).getAttribute('data-ui-arg'),'different-level');
      assert.equal(await page.locator('.stored-item').count(),41);
      await page.getByRole('button',{name:'Collapse',exact:true}).click();
      assert.equal((await geometry()).height,compact.height);
      await page.close();
    }
  }finally{await browser.close();}
});
