function activityReplay(raw){
  const {site,mission,orders}=raw??{};
  if(typeof site?.id!=='string'||typeof site.name!=='string'||!Number.isFinite(site.seed)||
    !Array.isArray(mission?.buildings)||mission.buildings.length>1200||
    !mission.buildings.some(b=>b?.type==='hq')||
    !mission.buildings.every((b,i)=>b?.id===i&&(Object.hasOwn(types,b.type)||b.type==='raidSupplies')&&
      Number.isInteger(b.l)&&b.l>=1&&b.l<=40&&['x','y','cx','cy','health','maxHealth','size','mag','radius'].every(key=>Number.isFinite(b[key]))&&
      b.size>0&&b.size<=12&&b.mag>0&&b.mag<=4&&b.maxHealth>0&&b.health<=b.maxHealth&&
      ['x','y','cx','cy','radius'].every(key=>Math.abs(b[key])<=64)&&
      (!b.defense||(Array.isArray(b.defense)&&b.defense.length<=6&&b.defense.every(Number.isFinite))))||
    !Array.isArray(mission.squads)||mission.squads.length>8||!mission.squads.every(s=>
      s&&Object.hasOwn(landingTroops,s.type)&&Number.isInteger(s.count)&&s.count>0&&s.count<=60&&
      Number.isInteger(s.berth)&&s.berth>=1&&s.berth<=8)||
    !Array.isArray(mission.landings)||mission.landings.length!==3||
    !mission.landings.every(lane=>lane&&typeof lane.name==='string'&&Number.isFinite(lane.x)&&Number.isFinite(lane.y))||
    !Array.isArray(orders)||orders.length<1||orders.length>96||orders[0]?.tick!==0||
    !orders.every((order,i)=>order&&Number.isInteger(order.tick)&&order.tick>=0&&order.tick<600&&
      (!i||orders[i-1].tick<=order.tick)&&['deploy','support','retreat','focus'].includes(order.kind)))return null;
  const field=mission.practiceTerrain;
  if(field!=null){
    if(field.version!==2)return null;
    if(field.front?.rectangular!==undefined&&field.front.rectangular!==true)return null;
    const island=homePracticeTerrain(field.front?.rectangular===true);
    if(field.n!==island.n||field.scale!==island.scale||field.ground!==island.ground||
      !['left','right','top','bottom'].every(key=>field.front?.[key]===island.front[key])||
      !Array.isArray(field.shore)||field.shore.length!==island.n||field.shore.some((y,i)=>y!==island.shore[i]))return null;
  }
  const cleanSite={id:site.id.slice(0,96),name:site.name.slice(0,80),seed:site.seed,
    tier:Number.isFinite(site.tier)?site.tier:undefined,kind:['friend','rival','ai','resource'].includes(site.kind)?site.kind:'ai',
    ...(['wood','stone','iron'].includes(site.resource)?{resource:site.resource}:{}),
    ...(Number.isFinite(site.x)?{x:site.x}:{}),...(Number.isFinite(site.y)?{y:site.y}:{})};
  return {site:cleanSite,mission,orders};
}

function normalizeIslandLossSnapshot(raw){
  if(!Number.isInteger(raw?.tier)||raw.tier<1||raw.tier>64||
    !Number.isSafeInteger(raw.seed)||raw.seed<0||!Array.isArray(raw.layout)||
    raw.layout.length<1||raw.layout.length>40)return null;
  const clean=[];
  let headquarters=0;
  for(const row of raw.layout){
    if(!Array.isArray(row)||row.length!==5)return null;
    const [type,x,y,l,r]=row;
    if(!Object.hasOwn(types,type)||!Number.isInteger(x)||!Number.isInteger(y)||
      x<0||y<0||x+types[type].size>12||y+types[type].size>12||
      !Number.isInteger(l)||l<1||l>40||(r!==0&&r!==1))return null;
    if(type==='hq')headquarters++;
    clean.push([type,x,y,l,r]);
  }
  return headquarters===1?{tier:raw.tier,seed:raw.seed,layout:clean}:null;
}
function normalizeActivityLog(raw){
  if(!Array.isArray(raw))return [];
  const allowed={
    battle:['victory','defeat','retreat','timeout','captured','liberated','defended','lost'],
    region:['charted'],chest:['claimed'],outpost:['captured','lost','defended'],camp:['liberated','lost','defended']
  };
  const seen=new Set(),records=[];
  let replayCount=0,replayBudget=105000;
  const candidates=raw.slice(0,90).filter(entry=>entry&&Number.isFinite(entry.at)).sort((a,b)=>b.at-a.at);
  for(const entry of candidates){
    if(typeof entry.id!=='string'||!/^[a-z0-9_-]{1,96}$/i.test(entry.id)||seen.has(entry.id)||
      !Object.hasOwn(allowed,entry.kind)||!allowed[entry.kind].includes(entry.outcome)||
      entry.at<=0||entry.at>8640000000000000)continue;
    if(typeof entry.subject!=='string'||!entry.subject.trim())continue;
    const event={id:entry.id,at:Math.floor(entry.at),kind:entry.kind,outcome:entry.outcome,
      subject:entry.subject.trim().slice(0,80)};
    if(['battle','camp','outpost'].includes(entry.kind)&&typeof entry.siteId==='string'&&
      /^[a-z0-9_-]{1,96}$/i.test(entry.siteId))event.siteId=entry.siteId;
    if(entry.kind==='chest'&&Number.isInteger(entry.gems)&&entry.gems>0&&entry.gems<=3)event.gems=entry.gems;
    if(entry.outcome==='lost'&&['camp','outpost'].includes(entry.kind)){
      const reconstruction=normalizeIslandLossSnapshot(entry.reconstruction);
      if(reconstruction)event.reconstruction=reconstruction;
    }
    if(entry.kind==='battle'){
      event.direction=entry.direction==='defense'?'defense':'attack';
      if(replayCount<12&&entry.replay){
        const replay=activityReplay(entry.replay);
        const size=replay?JSON.stringify(replay).length:0;
        if(size>0&&size<=replayBudget){event.replay=replay;replayCount++;replayBudget-=size;}
      }
    }
    seen.add(event.id);
    records.push(event);
    if(records.length===60)break;
  }
  return records;
}

function recordActivity(entry,persist=true){
  if(!state||!entry)return null;
  const before=state.activityLog??[],at=entry.at??Date.now();
  const id=entry.id??('event-'+at+'-'+Math.random().toString(36).slice(2,10));
  if(before.some(event=>event.id===id))return null;
  const next=normalizeActivityLog([{...entry,at,id},...before]);
  const saved=next.find(event=>event.id===id);
  if(!saved)return null;
  state.activityLog=next;
  if(persist&&!save()){state.activityLog=before;return null;}
  return saved;
}
