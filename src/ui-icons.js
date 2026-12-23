/* Shared material artwork and original vector illustrations for Rival Raiders. */
const marketItemArtwork=/*__MARKET_ITEM_ART__*/{};
const materialIconNames=new Set(['gold','wood','stone','wheat','iron','gems','raidEnergy']);
function materialIconId(name){return materialIconNames.has(name)?'material-icon-'+name:null;}
let frontierIconSequence=0;
function icon(name,size=24){
  const pixels=Number(size)||24,materialId=materialIconId(name);
  if(name==='islandPlayer')return `<svg class="fi-icon" width="${pixels}" height="${pixels}" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M6 27v-3a10 8 0 0 1 20 0v3Z" fill="#ffe3ab" stroke="#3a3540" stroke-width="1.7" stroke-linejoin="round"/><circle cx="16" cy="11" r="6" fill="#fff0cf" stroke="#3a3540" stroke-width="1.7"/></svg>`;
  if(materialId)return `<svg class="fi-icon fi-${name}" width="${pixels}" height="${pixels}" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><use href="#${materialId}"/></svg>`;
  if(name==='wall')return `<svg class="fi-icon fi-wall" width="${pixels}" height="${pixels}" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><image href="${wallArtwork[0]}" x="3" y="3" width="58" height="58"/></svg>`;
  if(Object.hasOwn(marketItemArtwork,name))return `<svg class="fi-icon fi-${name}" width="${pixels}" height="${pixels}" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><image href="${marketItemArtwork[name]}" width="64" height="64"/></svg>`;
  const id='fi-'+(++frontierIconSequence),u=n=>`url(#${id}-${n})`;
  const defs=`<defs>
    <linearGradient id="${id}-gold" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#fff0a8"/><stop offset=".42" stop-color="#f6c951"/><stop offset="1" stop-color="#cb8b24"/></linearGradient>
    <linearGradient id="${id}-wood" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#dfb278"/><stop offset="1" stop-color="#8c5734"/></linearGradient>
    <linearGradient id="${id}-steel" x1="0" y1="0" x2=".7" y2="1"><stop stop-color="#edf7ed"/><stop offset=".5" stop-color="#b8d1ca"/><stop offset="1" stop-color="#6b8f87"/></linearGradient>
    <linearGradient id="${id}-teal" x1="0" y1="0" x2=".5" y2="1"><stop stop-color="#74bba7"/><stop offset=".5" stop-color="#428c7c"/><stop offset="1" stop-color="#246253"/></linearGradient>
    <linearGradient id="${id}-lagoon" x1="0" y1="0" x2=".5" y2="1"><stop stop-color="#61e3dd"/><stop offset=".54" stop-color="#11a7a9"/><stop offset="1" stop-color="#08767f"/></linearGradient>
    <linearGradient id="${id}-green" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#b9d879"/><stop offset=".45" stop-color="#78ad57"/><stop offset="1" stop-color="#386c42"/></linearGradient>
    <linearGradient id="${id}-paper" x1="0" y1="0" x2=".6" y2="1"><stop stop-color="#fff9df"/><stop offset="1" stop-color="#ddc99d"/></linearGradient>
  </defs>`;
  const stroke='stroke="#503c29" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"';
  const army=`<path d="M14 35c0-16 6-24 18-24s18 8 18 24v16H14Z" fill="${u('steel')}" ${stroke}/>
    <path d="M19 33h26v15c-2 7-8 11-13 11S21 55 19 48Z" fill="#eac69a" ${stroke}/>
    <path d="M11 32c1-14 7-23 21-23s20 9 21 23l-21 4Z" fill="${u('teal')}" ${stroke}/>
    <path d="M29 9h6v27h-6Z" fill="${u('gold')}" ${stroke}/>
    <path d="M22 42h2m16 0h2" stroke="#334a40" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M29 50q3 2 6 0" stroke="#a97750" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M21 18q-5 4-5 9" stroke="#a5dac3" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  const shapes={
    supplyCrate:`<g stroke="#3b3730" stroke-width="2.5" stroke-linejoin="round">
      <path d="M5 15 43 7 59 16V51L21 59 5 49Z" fill="#97592c"/>
      <path d="M5 15 43 7 59 16 21 25Z" fill="#ffcd79"/>
      <path d="M21 25 59 16V51L21 59Z" fill="#d99a4c"/>
      <path d="m22 36 36-8M22 47l36-8M6 27l14 9M6 38l14 9" stroke="#844627" stroke-width="2"/>
      <path d="M24 51 54 21v7L26 56Z" fill="#ffd489" stroke="#995827"/>
      <path d="m10 14 6-1 14 10v34l-6 1V24ZM36 8l6-1 15 9v35l-6 1V18Z" fill="#7496a3"/>
      <path d="m32 29 16-4v15l-16 4Z" fill="#fff1c5" stroke-width="1.5"/>
      <path d="m40 28 2 4 5-.2-4 3 1 5-4-2-5 3 2-5-4-2 5-1Z" fill="#ce4932" stroke="none"/></g>`,
    medal:`<path d="M9 4h17l16 28H25Z" fill="#2988d0" ${stroke}/><path d="M38 4h17L39 32H22Z" fill="#e25046" ${stroke}/><path d="M47 6 34 29" stroke="#ffb654" stroke-width="4"/><circle cx="32" cy="41" r="19" fill="${u('gold')}" ${stroke}/><circle cx="32" cy="41" r="14" fill="#d8871a" stroke="#fff0a8" stroke-width="2"/><path d="m32 28 4 8 9 1-7 7 2 9-8-5-8 5 2-9-7-7 9-1Z" fill="#fff29b"/>`,
    marketBlueprint:`<g stroke="#293c50" stroke-width="3" stroke-linejoin="round"><path d="M10 18h15l6 5h22v32H9Z" fill="#e5b768"/><path d="m18 7 31 4-4 35-31-3Z" fill="#3699ce"/><path d="m22 16 20 3m-21 5 15 2m-16 5 19 2" stroke="#d8f4ff" stroke-width="2"/><path d="M9 31h46l-7 24H9Z" fill="#f6ce85"/><path d="M15 37h29" stroke="#ffe8ae" stroke-width="2"/></g>`,
    marketAttackPlan:`<g stroke="#334451" stroke-width="3" stroke-linejoin="round"><path d="M9 19h15l6 5h23v31H9Z" fill="#b6743d"/><path d="m17 7 32 4-4 32-31-2Z" fill="#fff0c9"/><path d="m20 18 7 4 5-4 9 3m-11 9 4 4m0-4-4 4" stroke="#376f65" stroke-width="2.5" stroke-linecap="round"/><path d="M9 35h45l-6 20H9Z" fill="#e8ae65"/></g>`,
    journal:`<g ${stroke}><path d="M10 11Q10 5 18 5h35v51H18q-8 0-8-7Z" fill="#235476"/><path d="M12 46h40v11H17q-9 0-5-11Z" fill="#fff1ca"/><path d="M17 6h37v40H17Z" fill="${u('lagoon')}"/><path d="M8 16h12M8 27h12M8 38h12" stroke="#e6f7ff" stroke-width="5"/><path d="m36 12 4 8 9 2-7 6 2 10-8-5-8 5 2-10-7-6 9-2Z" fill="${u('gold')}"/></g>`,
    friends:`<path d="M31 51v-8c0-8 4-13 12-13s12 5 12 13v8Z" fill="${u('steel')}" ${stroke}/><circle cx="43" cy="22" r="9" fill="#eac894" ${stroke}/><path d="M7 53V42c0-9 6-15 16-15s16 6 16 15v11Z" fill="${u('lagoon')}" ${stroke}/><circle cx="23" cy="20" r="11" fill="#f1d5a2" ${stroke}/><path d="M14 44v6m18-6v6" stroke="#a8ebe3" stroke-width="2.5" stroke-linecap="round"/>`,
    dailyChest:`<g stroke="#473028" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <path d="m5 29 38 4 16-8-1 21-15 10-37-5Z" fill="${u('wood')}"/>
      <path d="m43 33 16-8-1 21-15 10Z" fill="#89502f"/>
      <path d="M5 29c1-13 6-21 14-20l29 3c7 1 11 6 11 13l-16 9Z" fill="${u('wood')}"/>
      <path d="M43 34c0-11 2-18 6-21 6 1 10 5 10 12Z" fill="#9e5d33"/>
      <path d="M9 21 44 25m-30-12 35 4M9 43l29 4m8-3 9-6" stroke="#874c30" stroke-width="1.6" fill="none"/>
      <path d="M5 29c0-8 4-17 10-19l7 1c-6 2-10 11-10 19l1 22-7-1Zm31 4c1-11 4-18 9-21l7 2c-5 3-8 10-9 20v22l-7-1Z" fill="${u('gold')}" stroke-width="1.8"/>
      <path d="m5 29 38 5 16-9v5l-16 9-38-5Z" fill="${u('gold')}" stroke-width="1.8"/>
      <path d="m18 33 13 2v9q0 3-6 4-7-2-7-5Z" fill="#ffd975" stroke-width="1.8"/>
      <path d="M25 39v4" stroke-width="2.5"/>
      <path d="m7 31 9 1m16 2 9 1m5-2 10-6" fill="none" stroke="#fff1b3" stroke-width="1.5"/>
    </g>`,
    present:`<g stroke="#682f37" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
      <path d="m9 28 24 5 22-10-1 25-21 11L10 52Z" fill="#d74453"/><path d="m33 33 22-10-1 25-21 11Z" fill="#b53448"/>
      <path d="m6 23 22-9 30 6-24 11Z" fill="#f27b79"/><path d="M6 23v10l28 6 24-11v-8L34 31Z" fill="#e6505d"/>
      <path d="m16 19 9-4 26 8-8 4Z M23 36l10 2v20l-10-3Z M43 33l8-4v20l-8 4Z" fill="${u('gold')}" stroke-width="1.45"/>
      <path d="M32 18C17 16 12 9 18 5c5-3 12 4 14 13Zm0 0C32 9 42 3 47 7c6 6-4 11-15 11Z" fill="${u('gold')}" stroke-width="2"/>
      <path d="m30 16 6 1-1 6-7-1Z" fill="#ffe28a" stroke-width="1.3"/>
    </g>`,
    chartTreasure:`<ellipse cx="32" cy="56" rx="26" ry="4.5" fill="#122633" opacity=".42"/>
      <g stroke="#292329" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
        <path d="M8 33q0-4 4-4h38q5 0 5 4v15q0 6-6 6H14q-6 0-6-6Z" fill="#50364a"/>
        <path d="M12 35h36v12q0 3-4 3H16q-4 0-4-3Z" fill="#7d5148" stroke="none"/>
        <path d="M47 34h8v14q0 5-6 6h-4Z" fill="#3c2c42"/>
        <path d="M15 39h30m-28 6h24" stroke="#644038" stroke-width="1.6"/>
        <path d="M11 37h7v15h-5q-2 0-2-3Zm30 0h7v15h-7Z" fill="#ebaa45" stroke="#50332f" stroke-width="1.6"/>
        <path d="M14 41v7m30-7v7" stroke="#ffda7b" stroke-width="1.4"/>
        <path d="M11 33q0-3 5-3h30q5 0 5 3v3H11Z" fill="#342638"/>
        <g class="chart-treasure-lid">
          <path d="M8 33V26q0-8 5-12 4-3 10-3h22q7 0 11 5 3 4 3 11v5q0 4-5 4H12q-4 0-4-3Z" fill="#8e594c"/>
          <path d="M17 17q5-3 10-3h17q5 0 9 4v4H14q0-3 3-5Z" fill="#c1845c" stroke="none"/>
          <path d="M14 22q2-8 9-10h4q-5 4-5 11v8H14Zm27-10h6q6 4 6 11v8h-7v-8q0-7-5-11Z" fill="#ebaa45" stroke="#654137" stroke-width="1.5"/>
          <path d="M9 29h49v4q0 3-4 3H12q-3 0-3-3Z" fill="#ffc55d" stroke="#533537" stroke-width="1.8"/>
          <path d="M13 30h41" stroke="#fff09d" stroke-width="1.2"/>
        </g>
        <path d="M26 32q0-2 2-2h9q2 0 2 2v9q0 2-2 3l-5 2-4-2q-2-1-2-3Z" fill="#ffcf68" stroke="#4c3434" stroke-width="1.8"/>
        <path d="M32.5 35.5v5" stroke="#513735" stroke-width="2.5"/>
      </g>`,
    giftChest:`<g stroke="#473028" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
      <ellipse cx="32" cy="57" rx="24" ry="4.4" fill="#4e483a42" stroke="none"/>
      <path d="M9 34l35 5 12-8-1 18-12 8-33-5Z" fill="${u('wood')}"/>
      <path d="M44 39l12-8-1 18-12 8Z" fill="#855133"/>
      <path d="M9 34l12-10 35 6-12 9Z" fill="#805235"/>
      <path d="M13 34l9-7 30 4-9 6Z" fill="#342825"/>
      <path d="M14 36l28 4m-28 3 24 4m-24 0 24 4m8 1 6-4" stroke="#8c532e" fill="none" stroke-width="1"/>
      <path d="M10 34l6 .8V53l-6-1Zm27 4 6 1-.5 18-6-1Zm12-3 5-3-.5 17-5 3Z" fill="${u('gold')}"/>
      <path d="m10 51 33 5 12-7v2l-12 7-33-5Z" fill="#a36335" stroke-width="1"/>
      <path d="m22 36 10 1.5-.5 6-5 2.7-4.5-3Z" fill="${u('gold')}"/>
      <path d="M27 40v2.2" stroke-width="1.8"/>
      <g transform="matrix(1 .142857 -1.2 1 21 24.8)">
        <g class="gift-chest-lid">
          <path d="M0 0Q2-5 8-5h20q6 0 7 5v10H0Z" fill="${u('wood')}"/>
          <path d="M0 7h35v3H0Z" fill="${u('gold')}"/>
          <path d="M6-4h4V9H6Zm21 0h4V9h-4Z" fill="${u('gold')}" stroke-width="1"/>
          <path d="M2 3h31" fill="none" stroke="#a2613d" stroke-width="1"/>
          <path class="gift-chest-lining" d="M2 .2h31v6.2H2Z" fill="#553a2c" stroke="#c3884a" stroke-width="1.15"/>
        </g>
      </g>
    </g>`,
    harbour:`<path d="M27 21h10v29c7-2 11-5 13-10l-6-2 13-9 3 16-6-2c-4 10-11 15-22 16-11-1-18-6-22-16l-6 2 3-16 13 9-6 2c2 5 6 8 13 10Z" fill="${u('lagoon')}" stroke="#254751" stroke-width="3.1" stroke-linejoin="round"/><rect x="17" y="23" width="30" height="9" rx="4" fill="${u('gold')}" stroke="#6d492e" stroke-width="3"/><circle cx="32" cy="14" r="10" fill="${u('steel')}" stroke="#254751" stroke-width="3.2"/><circle cx="32" cy="14" r="4.8" fill="#31535a"/><path d="M32 35v16" stroke="#b3ede0" stroke-width="2.3" stroke-linecap="round"/>`,
    wave:`<path d="M5 45c12 0 11-29 30-32 10-2 20 4 21 14-6-6-14-5-16 1-3 9 9 12 19 14l-3 9H10Z" fill="#54cde6" stroke="#153c51" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M9 45c17 2 18-16 28-20-4 12 9 16 18 18l-2 6H11Z" fill="#268dc5"/>
      <path d="M22 32c6-16 18-20 29-13M12 47c7 2 14 0 21-6" fill="none" stroke="#ddfaf4" stroke-width="3.5" stroke-linecap="round"/>`,
    sun:`<path d="m32 4 6 10 11-5 1 11 10 5-6 8 5 10-11 2-4 11-9-5-9 8-4-11-12-1 5-10-10-8 10-6 1-12 11 6Z" fill="#f6aa3e" stroke="#693d2a" stroke-width="3.4" stroke-linejoin="round"/>
      <circle cx="32" cy="32" r="15" fill="#ffd86c" stroke="#a85b2e" stroke-width="3"/><path d="M23 31c1-5 4-8 8-9" fill="none" stroke="#fff5ad" stroke-width="4" stroke-linecap="round"/>`,
    mountain:`<path d="M5 52 21 25l6 8L39 9l20 43Z" fill="#7995b8" stroke="#304059" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="m39 12 17 38H40l-4-16 4-7Z" fill="#576d99"/><path d="m27 35 12-23 11 23-8-3-6 4-3-7Z" fill="#eff8ed"/>
      <path d="m9 50 12-19 6 8 9 11Z" fill="#79aa75"/><path d="m15 42 6-11 5 8-5-2Z" fill="#dfebd7"/>`,
    lighthouse:`<path d="M15 52h34v7H15Z" fill="#e9be7d" stroke="#453b37" stroke-width="3.4" stroke-linejoin="round"/>
      <path d="m22 52 4-34h12l4 34Z" fill="#fff1cb" stroke="#453b37" stroke-width="3.4"/>
      <path d="m25 29 1-8h12l1 8Zm-2 16 1-8h16l1 8Z" fill="#df7152"/>
      <path d="M23 21V11h18v10Z" fill="#ffdc75" stroke="#453b37" stroke-width="3"/><path d="M20 12 32 4l12 8Z" fill="#eb7950" stroke="#453b37" stroke-width="3" stroke-linejoin="round"/><path d="M32 46v5m-1-38v5" stroke="#695047" stroke-width="3" stroke-linecap="round"/>`,
    sail:`<path d="M10 47h44l-9 11H20Z" fill="#d89a51" stroke="#473b38" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M32 7v42" stroke="#63472e" stroke-width="4" stroke-linecap="round"/>
      <path d="M29 10 8 42h21Z" fill="#fff0bd" stroke="#4b5145" stroke-width="3.3" stroke-linejoin="round"/>
      <path d="M36 17q12 7 18 25H36Z" fill="#e77a53" stroke="#754832" stroke-width="3.2" stroke-linejoin="round"/>
      <path d="M19 52h24M16 38l10-15" stroke="#ffdc8e" stroke-width="2.8" stroke-linecap="round"/>`,
    fox:`<path d="m9 9 15 9h16l15-9-1 26Q45 49 32 56 18 49 9 35Z" fill="#ec9153" stroke="#413930" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="m13 15 9 7-8 7Zm38 0-9 7 8 7Z" fill="#ab5253"/>
      <path d="M11 34c11 1 15 9 21 14 6-5 11-13 21-14-4 11-14 17-21 20-7-3-17-9-21-20Z" fill="#fff0d4"/>
      <path d="m19 34 4 1m18 0 4-1" stroke="#392e27" stroke-width="3.7" stroke-linecap="round"/><path d="m27 46 5 4 5-4Z" fill="#44322c"/>`,
    star:`<path d="m32 5 8 16 18 3-13 13 3 19-16-8-16 8 3-19L6 24l18-3Z" fill="#ffcf63" stroke="#684a32" stroke-width="3.8" stroke-linejoin="round"/>
      <path d="m32 10 5 15 16 2-13 6 4 17-12-10-12 10 5-17-14-6 17-2Z" fill="#edac3d"/>
      <path d="m32 10 1 20-22-3 17-2Zm1 20 7 3 4 17-12-10Z" fill="#fff098"/>`,
    pencil:`<path d="M10 42 43 9q4-4 9 1l4 4q4 4 0 8L23 54 7 58Z" fill="#e5aa56" stroke="#4c3829" stroke-width="4" stroke-linejoin="round"/>
      <path d="m10 42 13 12-16 4Zm29-29 13 13 5-6-13-13Z" fill="#f0d5a6" stroke="#4c3829" stroke-width="3.5" stroke-linejoin="round"/><path d="m17 43 25-25" stroke="#ffe2a1" stroke-width="3.5" stroke-linecap="round"/>`,
    info:`<path d="M12 18 32 7l20 11v27L32 57 12 45Z" fill="${u('teal')}" stroke="#173847" stroke-width="4" stroke-linejoin="round"/><circle cx="32" cy="22" r="3.6" fill="#f9fcdf"/><path d="M32 32v12" stroke="#f9fcdf" stroke-width="6" stroke-linecap="round"/>`,
    marketplace:`<g stroke="#403744" stroke-width="3.2" stroke-linejoin="round"><path d="M13 22h38v31H13z" fill="#ba8453"/><path d="M19 24h26v16H19z" fill="#34535a"/><path d="M9 41h46v9H9z" fill="#efba77"/><path d="M12 12h40l8 14H4z" fill="#f9dda1"/><path d="M4 26h56v5q-5 9-13 3-7 7-15 0-8 7-15 0-8 6-13-3z" fill="#69bca8"/></g><path d="M23 14h8v11H19zm13 0h8l4 11H36z" fill="#59a78f"/><path d="M17 53v4m30-4v4" stroke="#403744" stroke-width="5" stroke-linecap="round"/>`,
    addTroops:`<path d="M15 53v-9a17 16 0 0 1 34 0v9Z" fill="${u('lagoon')}" ${stroke}/>
      <circle cx="32" cy="21" r="12" fill="#f1d5a2" ${stroke}/>
      <path d="M22 44v5" stroke="#a8ebe3" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="50" cy="46" r="12" fill="#087b83" stroke="#173847" stroke-width="2.8"/>
      <path d="M50 40v12m-6-6h12" stroke="#fffaf0" stroke-width="3.6" stroke-linecap="round"/>`,
    oak:`<path d="M27 52V36h10v16l4 4H23Z" fill="#c98a4e" stroke="#26362a" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M16 42C6 42 3 29 11 23c0-9 10-13 16-10 7-10 22-7 25 4 11 3 12 18 2 23-5 3-11 3-16 0-7 5-15 5-22 2Z" fill="#78b842" stroke="#26362a" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M10 30c4 6 12 6 16 1 7 6 15 4 18-2 5 3 12 1 14-3-1 11-12 16-21 11-5 6-15 6-20 3-4 0-7-4-7-10Z" fill="#488952"/>
      <path d="M16 25c2-5 8-6 12-5 2-5 7-7 12-5" fill="none" stroke="#d4ec79" stroke-width="4" stroke-linecap="round"/>`,
    build:`<g stroke="#2b302f" stroke-width="3.3" stroke-linejoin="round">
      <path d="m27 22 14 11-19 25c-5 7-21-1-16-8Z" fill="#ce7c30"/>
      <path d="m30 30 5 4-17 23-6-2Z" fill="#ab5724" stroke="none"/>
      <path d="M10 50 24 32" fill="none" stroke="#ffca77" stroke-width="3" stroke-linecap="round"/>
      <path d="M21 7 28 3q3-1 6 2l24 18q4 3 1 7l-8 11q-2 3-6 1L17 23q-4-3-1-7Z" fill="#90a9bf"/>
      <path d="m22 8 7-3 27 20-8 4L19 17Z" fill="#e1e8ef" stroke="none"/>
      <path d="m45 29 12-4q3 2 0 6l-7 9-5 1-7-5Z" fill="#627d99" stroke="none"/>
      <path d="m17 20 25 17 9-12" fill="none" stroke="#425872" stroke-width="2.5"/>
      <path d="m24 10 6-2 14 11" fill="none" stroke="#fffaf0" stroke-width="2.8" stroke-linecap="round"/>
    </g>`,
    builder:`<g stroke="#25354e" stroke-width="3" stroke-linejoin="round">
      <path d="M15 32C4 28 3 46 13 49l5-1m31-16c11-4 12 14 2 17l-5-1" fill="#ed955f"/>
      <path d="M13 27h38v15c0 13-8 19-19 19s-19-6-19-19Z" fill="#ffc08a"/>
      <path d="M13 36c3 3 3 7 4 11 4-1 7 3 15 3s11-4 15-3c1-4 1-8 4-11v8c0 11-7 17-19 17s-19-6-19-17Z" fill="#8a4e2e" stroke="none"/>
      <path d="M12 28C12 15 19 7 26 6l6-3 6 3c8 1 14 9 14 22Z" fill="#ffbc22"/>
      <path d="M27 6c-4 6-4 14-4 21m14-21c4 6 4 14 4 21" fill="none" stroke="#d88016" stroke-width="2.5"/>
      <path d="M29 9c-2 4-2 9-2 13m-8-7c-2 3-3 5-3 8" fill="none" stroke="#ffec95" stroke-width="2.7" stroke-linecap="round"/>
      <path d="M8 28c9-4 39-4 48 0 5 2 3 8-2 8-12-3-32-3-44 0-5 0-7-6-2-8Z" fill="#ffcd36"/>
      <path d="M12 31c10-3 30-3 40 0" fill="none" stroke="#fff096" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M23 40v2m18-2v2" stroke="#332733" stroke-width="4" stroke-linecap="round"/>
      <path d="M29 46q3-2 6 0m-8 5q5 4 10 0" fill="none" stroke="#693d31" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M29 53q3 1 6 0" stroke="#ffedca" stroke-width="2" stroke-linecap="round"/>
    </g>`,
    close:`<path d="m18 18 28 28m0-28L18 46" fill="none" stroke="#162f50" stroke-width="11" stroke-linecap="round"/>`,
    reset:`<path d="M50 22A21 21 0 1 1 13 17l-7-4 21-5-4 21-5-6a14 14 0 1 0 26 4Z" fill="#ed9870" stroke="#6f432e" stroke-width="4" stroke-linejoin="round"/>`,
    edit:`<path d="M10 15h30v37H10Z" fill="${u('paper')}" ${stroke}/><path d="M17 24h14m-14 9h14m-14 9h7" stroke="#b5b49a" stroke-width="2.5" stroke-linecap="round"/><path d="m25 47 5-14 20-23c3-3 9 3 7 6L36 41Z" fill="${u('gold')}" ${stroke}/><path d="m25 47 11-6-6-8Z" fill="#f9e3ba" ${stroke}/><path d="m47 14 7 6M32 35l16-18" stroke="#9e732e" stroke-width="2.5"/><path d="m26 46 5-3-3-3Z" fill="#334a40"/>`,
    drawPath:`<path d="M11 53 7 42l19-8q5-2 5-8V9h13v17q0 15-12 20z" fill="#edbd79" ${stroke}/><path d="m13 45 16-7q9-4 9-13V13" fill="none" stroke="#ffe6a8" stroke-width="3" stroke-linecap="round"/><path d="M49 37v18m-9-9h18" fill="none" stroke="#25594a" stroke-width="9" stroke-linecap="round"/><path d="M49 37v18m-9-9h18" fill="none" stroke="#a9df58" stroke-width="5" stroke-linecap="round"/>`,
    erasePath:`<path d="M11 53 7 42l19-8q5-2 5-8V9h13v17q0 15-12 20z" fill="#edbd79" ${stroke}/><path d="m13 45 16-7q9-4 9-13V13" fill="none" stroke="#ffe6a8" stroke-width="3" stroke-linecap="round"/><path d="M41 46h17" fill="none" stroke="#773b33" stroke-width="9" stroke-linecap="round"/><path d="M41 46h17" fill="none" stroke="#ffab88" stroke-width="5" stroke-linecap="round"/>`,
    army,
    collect:`<path d="m10 28 22-10 22 10-22 11Z" fill="#e1b87a" ${stroke}/><path d="m10 28 22 11 22-11v23L32 60 10 50Z" fill="${u('wood')}" ${stroke}/><path d="M32 39v21m-16-27v17m32-17v17" stroke="#765034" stroke-width="2.3"/><path d="M26 5v15h-8l14 14 14-14h-8V5Z" fill="${u('gold')}" ${stroke}/><path d="M30 8v13" stroke="#fff0b2" stroke-width="2.4" stroke-linecap="round"/>`,
    map:`<path d="m5 15 17-8 19 7 17-7v43l-17 8-19-7-17 7Z" fill="#ffdf9f" stroke="#394147" stroke-width="3.6" stroke-linejoin="round"/>
      <path d="m7 17 15-7v38L7 54Zm35 0 14-7v38l-14 7Z" fill="#fff2bd"/>
      <path d="M22 10v38m19-32v39" stroke="#af8752" stroke-width="2.8"/>
      <path d="m10 35 6-9 9 2 3 10-9 6-8-3Zm27 2 7-5 7 2 2 9-10 6-6-4Z" fill="#89be56"/>
      <path d="M17 39c8-11 15 8 30 1" fill="none" stroke="#bc683d" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="1 4"/>
      <path d="M43 22c-5 0-8 6-5 9l5 6 5-6c3-4 0-9-5-9Z" fill="#ec744f" stroke="#773f28" stroke-width="2"/><circle cx="43" cy="27" r="2" fill="#fff2c2"/>`,
    settings:`<path d="M27 5h10l3 8 5 2 8-2 6 9-5 7v6l5 7-6 9-8-2-5 2-3 8H27l-3-8-5-2-8 2-6-9 5-7v-6l-5-7 6-9 8 2 5-2Z" fill="${u('lagoon')}" stroke="#1e3c49" stroke-width="3.9" stroke-linejoin="round"/>
      <path d="m12 22 2-4 6 1 6-4 3-6h5" fill="none" stroke="#a6f3de" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="32" cy="32" r="11" fill="#fff5dd" stroke="#21505b" stroke-width="4"/>
      <path d="M33 44a12 12 0 0 0 11-11" fill="none" stroke="#57d4c3" stroke-width="2.5" stroke-linecap="round"/>`,
    move:`<path d="M28 23V14h-6L32 4l10 10h-6v9m5 5h9v-6l10 10-10 10v-6h-9M28 41v9h-6l10 10 10-10h-6v-9M23 28H14v-6L4 32l10 10v-6h9" fill="${u('steel')}" ${stroke}/><path d="m32 22 10 10-10 10-10-10Z" fill="${u('gold')}" ${stroke}/><path d="m27 31 5-5 5 5" fill="none" stroke="#fff1b2" stroke-width="2.3"/>`,
    upgrade:`<path d="M12 50q0-5 5-5h30q5 0 5 5v5q0 4-5 4H17q-5 0-5-4Z" fill="#b87435" ${stroke}/><path d="M23 46V29H12L32 7l20 22H41v17Z" fill="#8ad735" stroke="#30552d" stroke-width="4" stroke-linejoin="round"/><path d="m23 24 9-10 9 10m-14 7v9" fill="none" stroke="#e3fb83" stroke-width="3.5" stroke-linecap="round"/>`,
    spotUpgrade:`<path d="M8 34 30 8q2-3 4 0l22 26q2 3-2 3H43v15q0 4-4 4H25q-4 0-4-4V37H10q-4 0-2-3Z" fill="#4a992f" stroke="#27543f" stroke-width="4" stroke-linejoin="round"/><path d="M9 30 30 6q2-3 4 0l21 24q2 3-2 3H40v17H24V33H11q-4 0-2-3Z" fill="#85df46" stroke="#2c6543" stroke-width="3" stroke-linejoin="round"/><path d="m17 26 15-17 12 14M28 36v9" fill="none" stroke="#e4ff9c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
    clearTerrain:`<path d="M37 24l7 4-16 29-7-4Z" fill="${u('wood')}" ${stroke}/><path d="M17 20c7-10 20-13 31-8l5 4-3 5-9-1c-7-1-13 2-19 6l-7 1Z" fill="#dbe5e8" ${stroke}/><path d="m10 52 5-8 7 1 2 10-11 2Z" fill="#8d9d91" ${stroke}/>`,
    tree:`<path d="M28 34h8v23H28Z" fill="${u('wood')}" ${stroke}/><path d="M17 34c-10 0-11-13-4-18 0-7 6-12 12-10 5-6 15-3 17 3 10-1 17 9 12 17 5 10-4 19-14 15-6 7-19 4-23-7Z" fill="${u('green')}" ${stroke}/><path d="m32 44-1-19m0 9-10-9m11 14 11-11" fill="none" stroke="#4b783e" stroke-width="2.6" stroke-linecap="round"/><path d="M17 17q1-6 8-6m8-1q5-2 8 3" stroke="#d1e99b" stroke-width="2.8" fill="none" stroke-linecap="round"/>`,
    lock:`<path d="M19 27V18a13 13 0 0 1 26 0v9h-7v-9a6 6 0 0 0-12 0v9Z" fill="${u('steel')}" ${stroke}/><rect x="12" y="24" width="40" height="33" rx="8" fill="${u('gold')}" ${stroke}/><path d="M16 31h31" stroke="#fff0ad" stroke-width="2.5" stroke-linecap="round"/><circle cx="32" cy="38" r="5" fill="#735d3c"/><path d="m30 41-1 8h6l-1-8" fill="#735d3c"/>`,
    clock:`<circle cx="32" cy="33" r="24" fill="${u('wood')}" ${stroke}/><circle cx="32" cy="32" r="19" fill="${u('paper')}" stroke="#846a43" stroke-width="2.3"/><path d="M32 18v15l9 6" fill="none" stroke="#3c6657" stroke-width="4" stroke-linecap="round"/><circle cx="32" cy="33" r="3" fill="#b88c43"/><path d="M18 10 11 6M46 10l7-4" stroke="#7d6e50" stroke-width="5" stroke-linecap="round"/>`,
    raidSpeed:`<path d="M9 14 31 32 9 50Zm23 0 23 18-23 18Z" fill="${u('lagoon')}" stroke="#193756" stroke-width="5" stroke-linejoin="round"/>`,
    raidArtillery:`<path d="M16 45 39 14l13-5-1 14-24 33-11-2Z" fill="${u('steel')}" ${stroke}/><path d="m20 40 12 9m-8-14 12 9" stroke="#c38737" stroke-width="4"/><path d="m12 38-5 8m5 5-6 8" stroke="#e59d48" stroke-width="3.5" stroke-linecap="round"/>`,
    raidFlare:`<path d="m14 44 25-28 12 9-25 30-12-3Z" fill="#df6e50" ${stroke}/><path d="m23 35 13 10m-10-14 13 10" stroke="#efe0b9" stroke-width="4"/><path d="m45 5-3 8m15-4-6 7m9 8-8 1" fill="none" stroke="#e5ad37" stroke-width="4" stroke-linecap="round"/>`,
    raidMedkit:`<path d="M24 21v-6q8-5 16 0v6" stroke="#503c29" stroke-width="5"/><rect x="8" y="20" width="48" height="35" rx="7" fill="${u('paper')}" ${stroke}/><path d="M28 26h8v8h8v8h-8v8h-8v-8h-8v-8h8Z" fill="#d05a48"/>`,
    raidShock:`<path d="M32 12c12 0 19 11 19 23S44 55 32 55 13 47 13 35s7-23 19-23Z" fill="${u('lagoon')}" stroke="#224655" stroke-width="3.1"/><path d="M24 11V6h16v5" stroke="#456b72" stroke-width="5"/><path d="m35 22-11 15h8l-2 10 11-16h-8l2-9Z" fill="#dcfff8"/>`,
    raidBarrage:`<path d="m8 45 23-25 11-3-2 11-22 27Zm17-6L49 11l9-2-1 10-24 30Zm-1 15 21-24 10-2-2 10-21 23Z" fill="${u('steel')}" ${stroke}/><path d="m13 38 9 8m11-16 8 7m-9 10 9 8" stroke="#d49a4d" stroke-width="3.5"/>`,
    raidSmoke:`<path d="M17 51a12 12 0 1 1-3-23 15 15 0 0 1 27-7 13 13 0 1 1 7 30Z" fill="${u('steel')}" stroke="#344e5c" stroke-width="3"/><path d="M17 36c4-6 9-6 15-3m5-9c4-2 9 0 10 4" stroke="#f5fbec" stroke-width="3" stroke-linecap="round"/>`,
    raidCritters:`<path d="m13 34-7-6m11 17-8 5m42-16 7-6M47 45l8 5M25 16l-5-8m19 8 5-8" stroke="#4b4338" stroke-width="4" stroke-linecap="round"/><rect x="14" y="16" width="36" height="38" rx="12" fill="${u('gold')}" ${stroke}/><rect x="20" y="24" width="24" height="14" rx="4" fill="#2c505c"/><path d="M25 31h4m6 0h4" stroke="#a4fff6" stroke-width="3" stroke-linecap="round"/>`,
    shield:`<path d="M32 5 55 14v18c0 14-12 23-23 28C21 55 9 46 9 32V14Z" fill="${u('steel')}" ${stroke}/><path d="m32 11 17 7v14c0 10-8 18-17 22-9-4-17-12-17-22V18Z" fill="${u('teal')}" stroke="#48766b" stroke-width="2"/><path d="m32 17 4 10 11 1-9 7 3 11-9-6-9 6 3-11-9-7 11-1Z" fill="${u('gold')}" stroke="#4e6c55" stroke-width="1.8"/>`,
    health:`<path d="M32 57C29 55 5 39 5 23 5 13 12 7 21 8c5 0 9 3 11 7 2-4 6-7 11-7 9-1 16 5 16 15 0 16-24 32-27 34Z" fill="#e83b54" stroke="#791c38" stroke-width="3.5" stroke-linejoin="round"/><path d="M13 22c0-5 4-8 9-8" fill="none" stroke="#ffb1bb" stroke-width="4" stroke-linecap="round"/>`,
    home:`<path d="M11 29h42v28H11Z" fill="${u('paper')}" ${stroke}/><path d="M6 29 32 6l26 23-7 4-19-17-19 17Z" fill="${u('teal')}" ${stroke}/><path d="M25 37h14v20H25Z" fill="${u('wood')}" ${stroke}/><rect x="15" y="36" width="6" height="9" rx="1" fill="#edc76b" stroke="#9f8858" stroke-width="1.6"/><rect x="43" y="36" width="6" height="9" rx="1" fill="#edc76b" stroke="#9f8858" stroke-width="1.6"/><path d="m13 27 19-16 17 15" stroke="#8fc4b3" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
    flag:`<path d="M13 10v47" stroke="#1f424d" stroke-width="9" stroke-linecap="round"/><path d="M13 10v44" stroke="#3caaad" stroke-width="4" stroke-linecap="round"/>
      <path d="M15 12C31 3 40 20 57 11v29c-18 9-28-8-42 0Z" fill="${u('lagoon')}" stroke="#21424a" stroke-width="3.4" stroke-linejoin="round"/>
      <path d="M17 14c13-7 26 8 38 0v4c-15 6-23-7-38-1Z" fill="#9ce9d7"/>
      <path class="flag-star" d="m35 18 2.8 6.2 6.6.7-5 4 1.4 6.7-5.8-3.5-5.8 3.5 1.4-6.7-5-4 6.6-.7Z" fill="#ffdc76" stroke="#52633c" stroke-width="1.7"/>`,
    stash:`<path d="m7 20 25-10 25 10-25 12Z" fill="#e3bf87" ${stroke}/><path d="m7 20 25 12 25-12v31L32 61 7 50Z" fill="${u('wood')}" ${stroke}/><path d="M32 32v29M15 27v20m34-20v20" stroke="#775334" stroke-width="2.6"/><path d="m17 16 25 11v13l-10 4V32L7 20Z" fill="#efce8c" stroke="#8c6b43" stroke-width="1.8"/><path d="M39 45h10" stroke="#68472f" stroke-width="3" stroke-linecap="round"/>`,
    rotate:`<path d="M15 21A20 20 0 1 1 10 40" fill="none" stroke="#334a40" stroke-width="10" stroke-linecap="round"/><path d="M15 21A20 20 0 1 1 10 40" fill="none" stroke="#a1cbb5" stroke-width="6" stroke-linecap="round"/><path d="m8 8 3 20 19-4Z" fill="${u('gold')}" ${stroke}/><path d="m27 30 8-4 6 10-8 4Z" fill="${u('wood')}" ${stroke}/>`,
    arrow:`<path d="M8 24h28V13l21 19-21 19V40H8Z" fill="#193756" stroke="#193756" stroke-width="5" stroke-linejoin="round"/>`,
    search:`<circle cx="26" cy="26" r="16" fill="#fffcf2" stroke="#314965" stroke-width="6"/><path d="m38 38 16 16" stroke="#314965" stroke-width="8" stroke-linecap="round"/>`,
    barracksResearch:`<defs>
      <linearGradient id="${id}-lens" x1="0" y1="0" x2=".72" y2="1">
        <stop stop-color="#e2f8fc"/><stop offset=".5" stop-color="#8ac8df"/><stop offset="1" stop-color="#4389a9"/>
      </linearGradient>
      <linearGradient id="${id}-grip" x1="0" y1="0" x2="1" y2=".75">
        <stop stop-color="#f5ac60"/><stop offset=".48" stop-color="#e38342"/><stop offset="1" stop-color="#a94e31"/>
      </linearGradient>
      </defs>
      <path d="m36 36 12 9-4 6-13-12Z" fill="#6d8991" stroke="#233846" stroke-width="3" stroke-linejoin="round"/>
      <path d="m45 42 14 11q2 2 0 4l-4 4q-2 2-4 0L39 49q-2-2 0-4l3-3q1-1 3 0Z"
        fill="${u('grip')}" stroke="#49342f" stroke-width="3.3" stroke-linejoin="round"/>
      <path d="m44 46 10 9" stroke="#ffd292" stroke-width="2.7" stroke-linecap="round"/>
      <circle cx="25" cy="25" r="21.4" fill="${u('steel')}" stroke="#263746" stroke-width="3.6"/>
      <path d="M7.7 25A17.4 17.4 0 0 1 25 7.6" stroke="#fff9e7" stroke-width="2.8" stroke-linecap="round"/>
      <circle cx="25" cy="25" r="15.5" fill="${u('lens')}" stroke="#314e60" stroke-width="2.4"/>
      <path d="M26 37a12 12 0 0 0 11-10" stroke="#bde9ef" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="19.5" cy="18.6" rx="4.8" ry="3.4" transform="rotate(-34 19.5 18.6)" fill="#fffdeb"/>
      <circle cx="27.7" cy="15.2" r="1.65" fill="#fffdeb"/>`,
    check:`<circle cx="32" cy="32" r="25" fill="#82c83e" stroke="#264a32" stroke-width="3.7"/><path d="M11 29c2-12 11-18 21-18" fill="none" stroke="#cdf087" stroke-width="3.5" stroke-linecap="round"/><path d="m18 32 10 10 18-21" fill="none" stroke="#3b782f" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="m18 30 10 10 18-21" fill="none" stroke="#fffceb" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`
  };
  const simple={
    cancel:'M18 18 46 46M46 18 18 46',plus:'M32 15v34M15 32h34',minus:'M15 32h34',undo:'M22 15 8 29l14 14M10 29h27c13 0 18 12 12 21',redo:'M42 15 56 29 42 43M54 29H27c-13 0-18 12-12 21',help:'M24 23c0-12 21-13 21 0 0 9-12 9-12 16M33 49v1'
  };
  let shape=shapes[name];
  if(!shape&&simple[name]){
    const round=['cancel','plus','minus','help'].includes(name);
    shape=(round?`<circle cx="32" cy="32" r="26" fill="${u('steel')}" ${stroke}/>`:'');
    shape+=`<path d="${simple[name]}" fill="none" stroke="#334a40" stroke-width="${round?5:7}" stroke-linecap="round" stroke-linejoin="round"/><path d="${simple[name]}" fill="none" stroke="#f8f2d6" stroke-width="${round?2.5:3.5}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  shape ||= shapes.flag;
  return `<svg class="fi-icon fi-${name}" width="${pixels}" height="${pixels}" viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false">${defs}${shape}</svg>`;
}
