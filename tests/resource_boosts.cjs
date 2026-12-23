
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const core=fs.readFileSync(path.join(__dirname,'../src/game-core.js'),'utf8');
const functions=core.slice(core.indexOf('function earnedResourceFactor'),core.indexOf('function dailyRewardInfo'));
const hourMs=3600000,start=hourMs,end=start+30*60000;
function make(expires=end){
 const context=vm.createContext({hourMs,state:{rewardBoosts:{resources:expires},res:{wood:0}},resourceCaps:()=>({wood:120})});
 vm.runInContext(functions,context);
 const run=code=>vm.runInContext('JSON.stringify('+code+')',context);
 return {run,context,get:(code)=>JSON.parse(run(code))};
}
test('production doubles inside the boost and accrues normally on both sides of a saved expiry',()=>{
 const {get}=make(),rate=60;
 assert.deepEqual(get('resourceProductionCredit('+start+','+end+','+rate+',120)'),{earned:60,next:end});
 assert.deepEqual(get('resourceProductionCredit('+(start-600000)+','+(end+600000)+','+rate+',120)'),{earned:80,next:end+600000});
 assert.deepEqual(get('resourceProductionCredit('+end+','+(end+600000)+','+rate+',120)'),{earned:10,next:end+600000});
 assert.deepEqual(get('resourceProductionCredit('+start+','+end+','+rate+',12)'),{earned:12,next:end});
 const fractional=get('resourceProductionCredit('+(start-15000)+','+(start+30000)+','+rate+',120)');
 assert.equal(fractional.earned,1);assert.equal(fractional.next,start+22500);
 assert.deepEqual(get('resourceProductionCredit('+fractional.next+','+(start+52500)+','+rate+',120)'),{earned:1,next:start+52500});
});
test('earned awards double while moving stock into storage never applies another bonus',()=>{
 const {get}=make();
 assert.deepEqual(get('earnedResources({wood:30},'+start+')'),{wood:60});
 assert.deepEqual(get('earnedResources({wood:30},'+end+')'),{wood:30});
 assert.deepEqual(get('addResources({wood:30})'),{wood:30});
 assert.deepEqual(get('addResources({wood:120})'),{wood:90});
});


test('the resource popup shows the effective hourly rate and drops its badge at expiry without doubling stock',()=>{
 const ui=fs.readFileSync(path.join(__dirname,'../src/game-ui.js'),'utf8');
 const {context}=make();
 Object.assign(context,{
  resourceUnlocked:()=>true,resourceCaps:()=>({wood:70000}),resourceRates:()=>({wood:900}),
  headquartersStorage:()=>({wood:20000}),headquartersProgress:()=>5,sandboxResources:false,
  resourceLabels:{wood:'Wood'},types:{lumber:{name:'Sawmill',yield:'wood'}},producerUnlocked:()=>true,
  raidableResources:[],activePanel:null,activeResource:null,storageSignature:'',
  icon:()=>'',number:n=>n.toLocaleString('en-GB'),esc:x=>x,modelImage:()=>'',button:label=>label,
  el:()=>({classList:{add(){}}}),modal:(_title,html)=>output.push(html)
 });
 const output=[];
 context.state.res.wood=70000;
 context.state.buildings=[{type:'lumber',l:5,storedYield:422}];
 vm.runInContext(ui.slice(ui.indexOf('  function showResources('),ui.indexOf('  function toast(',ui.indexOf('  function showResources('))),context);
 vm.runInContext('Date.now=()=>'+(end-1)+'; showResources("wood")',context);
 assert.match(output[0],/Double resources active">2&times;/);
 assert.match(output[0],/1,800 \/ hr/);
 assert.match(output[0],/<strong>422<\/strong>/);
 vm.runInContext('Date.now=()=>'+end+'; showResources("wood")',context);
 assert.doesNotMatch(output[1],/storage-boost/);
 assert.match(output[1],/900 \/ hr/);
});
