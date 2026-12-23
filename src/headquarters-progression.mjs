export const HEADQUARTERS_PROGRESSION_REVISION=4;

// Revision 3 bundled several late levels into one. Keep the old mapping for saves.
const compactHeadquartersStages=[1,2,3,4,5,6,7,8,9,10,11,14,17,21,25];
export const headquartersStages=Object.freeze(Array.from({length:25},(_,index)=>index+1));
export const landingCraftSlots=Object.freeze([[1,2],[4,3],[6,4],[9,5],[12,6],[16,7],[20,8]]);
export const maxLandingCraft=landingCraftSlots.at(-1)[1];
export const resourceHeadquarters=Object.freeze({stone:6,wheat:6,iron:9});
export const resourceProducerHeadquarters=Object.freeze({quarry:7,ironmine:10,farm:resourceHeadquarters.wheat});
export const outpostRadar=Object.freeze({wood:3,stone:6,iron:9});
export const radarMaxLevel=9;
// Seven playable storage levels. The upper tiers cover full Armory prices.
export const goldStorageCapacity=Object.freeze([15000,25000,40000,275000,1350000,3500000,4250000]);
const headquartersExperienceLevels=Object.freeze([1,1,1,3,5,7,12,16,18,20,22,24,26,28,30,32,35,37,39,42,45,47,49,51,53,55]);

export function headquartersExperienceLevel(targetLevel){
  return headquartersExperienceLevels[targetLevel]??1;
}

export function headquartersAllowsResource(resource,level){
  return level>=(resourceHeadquarters[resource]??1);
}

// Headquarters-only capacity in thousands, with each pair ordered gold/wood, stone/iron.
// Reference: https://boombeach.fandom.com/wiki/Headquarters#Statistics
const headquartersStorageTiers=[
  [10,5],[15,5],[20,5],[20,5],[20,6],[20,7],[20,8],[20,10],[20,12],[20,15],[20,18],
  [21,21],[25,25],[30,30],[35,35],[40,40],[50,50],[60,60],[70,70],[80,80],
  [100,100],[120,120],[140,140],[170,170],[200,200]
];

export function headquartersStorage(level){
  const [goldWood,stoneIron]=headquartersStorageTiers[headquartersTierProgress(level)-1];
  return {gold:goldWood*1000,wood:goldWood*1000,stone:stoneIron*1000,iron:stoneIron*1000};
}

export function headquartersTier(progress){
  const index=headquartersStages.findIndex(stage=>stage>=progress);
  return index<0?headquartersStages.length:index+1;
}

export function headquartersTierProgress(level){
  return headquartersStages[Math.max(1,Math.min(headquartersStages.length,level))-1];
}

export function savedHeadquartersLevel(level,revision){
  return revision===3?compactHeadquartersStages[level-1]:level;
}

export function savedHeadquartersCap(revision){
  return revision===3?compactHeadquartersStages.length:headquartersStages.length;
}

export function validHeadquartersUpgrade(level,target){
  if(target===level+1)return true;
  // A paid compact upgrade can still complete at its original destination.
  const index=compactHeadquartersStages.indexOf(target);
  return index>0&&Number.isInteger(level)&&level>=compactHeadquartersStages[index-1]&&level<target;
}
