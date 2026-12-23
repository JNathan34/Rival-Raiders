// The battle owns its copies. Only a chart assignment gets cloud callbacks.
const IslandBattles=(()=>{
  const homeBack=()=>ArchipelagoView.homeSelected()?
    $('archipelago').querySelector('[data-chart-action="testHome"]')?.focus({preventScroll:true}):UI.showProfileOverview('testDefences');
  const available=site=>!friendScene&&!editSession&&!selection&&!villageLoading&&!villagePaused&&
    !BattleView.opened()&&(site?ArchipelagoView.scoutingIsland(site):!ArchipelagoView.opened()||ArchipelagoView.homeSelected());

  function homeBase(now){
    const hq=headquartersProgress(),levels=sharedDefenseLevels(state,now);
    const buildings=state.buildings.filter(b=>!b.stored&&!isRaidDecoration(b.type)&&!types[b.type]?.retired)
      .map(b=>({type:b.type,x:b.x,y:b.y,r:b.r,l:b.type==='hq'?hq:levels[b.type]??b.l,
        building:!!b.buildEndsAt&&!b.upgradeTo}));
    return {buildings,hqProgress:hq,defenseHealth:statueMultiplier('defenseHealth'),defenseDamage:statueMultiplier('defenseDamage')};
  }
  function fleet(){
    const squads=raidLandingSquads(state.landingCraft,constructionHeadquarters());
    if(squads.some(s=>landingTroops[s.type].damage))return {squads,loaned:false};
    return {loaned:true,squads:[1,2].map(berth=>({berth,type:'infantry',count:8,craftLevel:4}))};
  }
  function missionFor(base,squads,now){
    const level=constructionHeadquarters();
    return createIslandRaid(base,structuredClone(squads),{
      troopLevels:readyTroopLevels(state,level,now),
      troopHealth:statueMultiplier('troopHealth')*raidTimedTroopMultiplier(state,'troopHealth',now),
      troopDamage:statueMultiplier('troopDamage')*raidTimedTroopMultiplier(state,'troopDamage',now),
      gunboat:{hq:level,level:readyGunboatLevel(state.gunboat,level,now),
        abilityLevels:readyGunboatAbilityLevels(state.gunboat,level,now)}
    });
  }
  function artFor(site,mission){
    if(!site)return captureHomePracticeArt();
    if(site.scene)return withFriendVillageScene(site.scene,captureHomePracticeArt);
    return replayArt(mission);
  }
  function replayArt(mission){
    // A recording describes the departed island, even if it has since moved.
    // Rebuild visual objects from the combat plots. Never load a village save.
    const field=mission.practiceTerrain;
    if(field?.version!==2)return null;
    const {coastalStart,cleared,paths,pathStyles,landmarkSite,decor}=mission.scenery??{};
    const buildings=mission.buildings.map(b=>({
      id:'b'+(b.id+1),type:b.type,l:b.l,r:b.r,x:Math.round(b.x/field.scale),y:Math.round(b.y/field.scale)
    }));
    if(Array.isArray(decor)&&decor.length+buildings.length<=villageStructureLimit){
      for(const b of decor)if(b&&isRaidDecoration(b.type)&&types[b.type]&&!types[b.type].retired)
        buildings.push({id:'b'+(buildings.length+1),type:b.type,l:b.l??1,r:b.r,x:b.x,y:b.y,statue:b.statue});
    }
    const raw={buildings,buildingProgressionRevision:BUILDING_PROGRESSION_REVISION,productionRevision:PRODUCTION_REVISION,
      coastalStart:coastalStart!==false,landmarkSite,cleared:Array.isArray(cleared)?cleared:[],paths,pathStyles,landingCraft:[]};
    const scene=createFriendVillageScene(raw);
    if(scene)return withFriendVillageScene(scene,()=>captureHomePracticeArt(field));
    // Legacy layouts with a retired building may not pass today's village
    // validation. Keep their combat plots in their recorded coordinates.
    const art=captureHomePracticeArt(field);
    art.scenery=[];art.byPosition.clear();
    return art;
  }
  function setup(site=null,previous=null,focus=null){
    if(!available(site)){toast('Finish what you are doing before starting practice.');return;}
    const {squads,loaned}=previous??fleet();
    const back=site?()=>ArchipelagoView.resumeScout(site):homeBack;
    const target=site?site.name:state.profile.name;
    const crew=squads.map(s=>({...s}));
    const choice={squads:crew,loaned};
    const blocked=!crew.some(s=>landingTroops[s.type].damage);
    const row=s=>'<li class="troop-choice"><button class="ui-button troop-choice-load" type="button" data-practice-berth="'+s.berth+
      '" aria-label="Change craft '+s.berth+', '+s.count+' '+UI.escape(landingTroops[s.type].name)+'">'+
      UI.troopChoiceCard(s.type,s.count,'Craft '+s.berth+' · Lv '+s.craftLevel+icon('edit',16))+'</button></li>';
    UI.modal(site?'Friendly battle':'Test my defences',
      '<div class="practice-brief">'+icon('islandPlayer',40)+'<div><strong>'+UI.escape(target)+' · HQ '+
      (site?.base.hqProgress??headquartersProgress())+'</strong><p>Free practice · No losses, rewards or cooldown</p></div></div>'+
      '<p class="practice-caption">'+(loaned?'Borrowed fleet. ':'')+'Tap a craft to try different troops. Your harbour stays the same.</p>'+
      '<ul class="troop-options practice-fleet" aria-label="Practice fleet">'+crew.map(row).join('')+'</ul>'+
      (blocked?'<p class="practice-warning" role="status">Choose at least one squad that can attack.</p>':''),
      [{label:site?'Back to scout':'Back',onClick:back},{label:'Start practice',primary:true,icon:'flag',
        disabled:blocked,onClick:()=>practice(site,choice)}],'shield');
    $('dialogPanel').classList.add('practice-panel','troop-panel');
    for(const pick of $('panelbody').querySelectorAll('[data-practice-berth]')){
      const squad=crew.find(s=>s.berth===Number(pick.dataset.practiceBerth));
      pick.onclick=()=>chooseSquad(site,choice,squad);
      if(focus===squad.berth)pick.focus({preventScroll:true});
    }
  }
  function chooseSquad(site,choice,squad){
    const level=constructionHeadquarters(),levels=readyTroopLevels(state,level,Date.now());
    const back=()=>setup(site,choice,squad.berth);
    const changes=Object.entries(landingTroops).filter(([type,t])=>t.unlock<=level&&landingSquadCapacity(type,squad.craftLevel));
    let selected=squad.type;
    const row=([type,t])=>{
      const count=landingSquadCapacity(type,squad.craftLevel),current=type===selected;
      return '<li class="troop-choice'+(current?' is-loaded':'')+'"><button class="ui-button troop-choice-load" type="button" '+
        'data-practice-type="'+type+'" aria-pressed="'+current+'">'+
        UI.troopChoiceCard(type,count,'Level '+(levels[type]??1)+' · '+UI.escape(t.reach))+'</button></li>';
    };
    const fitsAll=()=>choice.squads.every(s=>landingSquadCapacity(selected,s.craftLevel)>0);
    function apply(all){
      for(const s of choice.squads)if(all||s===squad){
        s.type=selected;s.count=landingSquadCapacity(selected,s.craftLevel);
      }
      back();
    }
    UI.modal('Choose troops · Craft '+squad.berth,
      '<ul class="troop-options" aria-label="Practice troops">'+changes.map(row).join('')+'</ul>',
      [{label:'Back',onClick:back},...(choice.squads.length<2?[]:[{label:'All craft',disabled:()=>!fitsAll(),onClick:()=>apply(true)}]),
        {label:'This craft',primary:true,onClick:()=>apply(false)}],'army');
    $('dialogPanel').classList.add('practice-panel','troop-panel');
    const buttons=$('panelbody').querySelectorAll('[data-practice-type]');
    for(const button of buttons)button.onclick=()=>{
      selected=button.dataset.practiceType;
      for(const other of buttons){
        other.setAttribute('aria-pressed',String(other===button));
        other.parentElement.classList.toggle('is-loaded',other===button);
      }
      if(choice.squads.length>1)$('dialogFooter').querySelector('[data-modal-index="1"]').disabled=!fitsAll();
    };
  }
  function practice(site=null,selection=null){
    if(!available(site)||site&&site.kind!=='friend')return;
    const now=Date.now(),base=site?.base??homeBase(now),crew=selection??fleet();
    const mission=missionFor(base,crew.squads,now);
    const opponent=site??{id:'home-practice',kind:'home',name:state.profile.name,tier:base.hqProgress};
    BattleView.open(opponent,mission,{
      cost:0,practice:site?'friend':'home',practiceArt:artFor(site,mission),loaned:crew.loaned,
      start:()=>{},finish:result=>result,changeCrew:()=>setup(site,crew),
      back:site?()=>ArchipelagoView.resumeScout(site):homeBack,
      backLabel:site?'Back to friend island':ArchipelagoView.homeSelected()?'Back to map':'Back to your island profile'
    });
  }
  function blocker(chart,squads){
    if(!chart||chart.mode!=='chart'||sandboxResources)return 'Switch to Survival to raid a rival.';
    if(chart.pending)return 'The previous raid is closing. Check again shortly.';
    if(Date.now()>=chart.refreshAt)return 'The map has refreshed. Return to the map for a new rival.';
    if(chart.playing)return 'This player is online and protected. Check again later.';
    if(chart.busy)return 'Another raid is in progress on this island.';
    if(!squads.some(s=>landingTroops[s.type]?.damage))return 'Load attacking troops at the harbour first.';
    if(!afford({gold:chart.cost}))return 'You need more gold to launch this raid.';
    return '';
  }
  let launchingRival=null;
  const launching=site=>launchingRival===site;
  const raidCheckpointKey=()=> 'rival-raiders-raid-'+CloudVillage.link.player.id;
  async function abandon(opponentId,pending){
    const {id}=pending,key=raidCheckpointKey();
    let progress;
    try{progress=JSON.parse(localStorage.getItem(key));}catch{}
    let orders;
    if(progress?.id===id&&progress.orders?.length&&pending.mission){
      const state=raidAtTick(pending.mission,progress.orders,progress.tick,false);
      if(state)orders=state.result?progress.orders:[...progress.orders,{tick:progress.tick,kind:'retreat'}];
    }
    let response;
    if(orders){
      try{response=await CloudVillage.runPlayerRaid(opponentId,'raid',{id,orders});}
      catch(error){if(error.status!==412&&error.status!==422)throw error;}
    }
    response??=await CloudVillage.runPlayerRaid(opponentId,'raid',{id,abandon:true});
    try{localStorage.removeItem(key);}catch{}
    return response.result;
  }
  async function attack(site){
    if(!available(site)||site.kind!=='rival'||launchingRival)return;
    const {chart,opponentId}=site,squads=raidLandingSquads(state.landingCraft,constructionHeadquarters());
    const reason=blocker(chart,squads);
    if(reason){toast(reason);return;}
    const id=crypto.randomUUID(),key=raidCheckpointKey();
    let mission,settled=false,won=false;
    launchingRival=site;
    ArchipelagoView.refreshRivalLaunch(site);
    try{
      const confirmed=await CloudVillage.runPlayerRaid(opponentId,'raid-start',{id,chart:chart.chart});
      mission=confirmed.mission;
    }catch(error){
      site.launchFailed=true;
      if(ArchipelagoView.scoutingIsland(site)){
        toast(error.message||'Could not launch the raid. Check the map and try again.');
        ArchipelagoView.finishRival(site,false);
      }
      return;
    }finally{
      launchingRival=null;
      ArchipelagoView.refreshRivalLaunch(site);
    }
    if(!available(site))return;
    BattleView.open(site,mission,{
      cost:0,rewards:chart.loot,practiceArt:artFor(site,mission),backLabel:'Back to map',
      checkpoint:(orders,tick)=>{
        try{localStorage.setItem(key,JSON.stringify({id,orders,tick}));}catch{}
      },
      back:async()=>{
        try{if(!settled)won=(await abandon(opponentId,{id,mission})).won;}
        catch(error){toast(error.message||'Could not close the previous raid.');}
        finally{ArchipelagoView.finishRival(site,true,false,won);}
      },
      start:()=>{},
      finish:async(_result,orders)=>{
        const {result}=await CloudVillage.runPlayerRaid(opponentId,'raid',{id,orders});
        settled=true;won=result.won;
        try{localStorage.removeItem(key);}catch{}
        return result;
      }
    });
  }
  return {setup,practice,attack,abandon,blocker,replayArt,launching};
})();
