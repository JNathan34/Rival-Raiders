export const HEADQUARTERS_PROGRESSION_REVISION=4;

// Revision 3 bundled several late levels into one. Keep the old mapping for saves.
const compactHeadquartersStages=[1,2,3,4,5,6,7,8,9,10,11,14,17,21,25];
export const headquartersStages=Object.freeze(Array.from({length:25},(_,index)=>index+1));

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
