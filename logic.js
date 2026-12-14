/* ===== RNG SIMULATOR — GAME LOGIC (pure, no DOM) ===== */
var G = (function(){
"use strict";
const TIERS = [
  {k:"common",     n:"Common",       p:.5,    a:0,   v:2,     c:"#b7bccf"},
  {k:"uncommon",   n:"Uncommon",     p:.25,   a:.4,  v:8,     c:"#4ade80"},
  {k:"rare",       n:"Rare",         p:.06,   a:.8,  v:40,    c:"#38bdf8"},
  {k:"epic",       n:"Epic",         p:.012,  a:1.2, v:300,   c:"#b65cff"},
  {k:"legendary",  n:"Legendary",    p:1e-3,  a:1.6, v:3500,  c:"#ffc53d"},
  {k:"mythical",   n:"Mythical",     p:8e-5,  a:2.0, v:5e4,   c:"#ff3b4f"},
  {k:"divine",     n:"Divine",       p:5e-6,  a:2.4, v:9e5,   c:"#fff3a8"},
  {k:"secret",     n:"Secret",       p:1e-7,  a:2.8, v:1e7,   c:"#ff7ad9"},
  {k:"impossible", n:"Impossible",   p:1e-10, a:1.2, v:1e10,  c:"#ff00c8"},
  {k:"undiscovered",n:"Undiscovered",p:1e-13, a:1.2, v:1e12,  c:"#18ffd1"},
  {k:"ede",        n:"EDE!!!!",      p:1e-15, a:1.2, v:1e14,  c:"#ff1f3d"},
  {k:"holy",       n:"Holy",         p:1e-17, a:1.2, v:1e16,  c:"#ffe9a6"},
  {k:"cosmic",     n:"Cosmic",       p:1e-19, a:1.2, v:1e18,  c:"#5b8cff"},
  {k:"infinity",   n:"Infinity",     p:1e-21, a:1.2, v:1e20,  c:"#c86bff"},
  {k:"omega",      n:"Omega",        p:1e-23, a:1.2, v:1e22,  c:"#d9e2ec"},
  {k:"godly",      n:"GODLY",        p:1e-25, a:1.2, v:1e24,  c:"#ff9f1c"},
  {k:"abtinium",   n:"ABTINIUM",     p:1e-27, a:1.2, v:1e26,  c:"#00ffa3"},
  // Update 11.2: 11 rarities rarer than ABTINIUM (Ibski is the middle one, MIESKOOOOO!!!! is the last)
  {k:"nebulon",    n:"Nebulon",      p:1e-29, a:1.2, v:1e28,  c:"#ff6ec7"},
  {k:"quantum",    n:"Quantum",      p:1e-31, a:1.2, v:1e30,  c:"#00e5ff"},
  {k:"eternal",    n:"Eternal",      p:1e-33, a:1.2, v:1e32,  c:"#ffd700"},
  {k:"paradox",    n:"Paradox",      p:1e-35, a:1.2, v:1e34,  c:"#9d4dff"},
  {k:"supreme",    n:"Supreme",      p:1e-37, a:1.2, v:1e36,  c:"#ff3d00"},
  {k:"ibski",      n:"Ibski",        p:1e-39, a:1.2, v:1e38,  c:"#bfe9ff"},
  {k:"titan",      n:"Titan",        p:1e-41, a:1.2, v:1e40,  c:"#b0ff3b"},
  {k:"galaxion",   n:"Galaxion",     p:1e-43, a:1.2, v:1e42,  c:"#7a5cff"},
  {k:"hyper",      n:"Hyper",        p:1e-45, a:1.2, v:1e44,  c:"#ff2fa0"},
  {k:"ultimate",   n:"ULTIMATE",     p:1e-47, a:1.2, v:1e46,  c:"#f5f5f5"},
  {k:"mieskooooo", n:"MIESKOOOOO!!!!",p:1e-49,a:1.2, v:1e48,  c:"#ff00ff"}
];
const PRICE_EDGE = 1.2;          // on average a spin pays back 1.2x its price (jackpot tiers not counted)
const PITY_SPINS = 150;   // Update 11: pity is back
const BASE_CAPACITY = 1000, CAP_PER_REBIRTH = 500;
const REBIRTH_LUCK = 0.5;        // +50% luck per rebirth

/* ---------- seeded PRNG for content generation ---------- */
function mulberry(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

/* ---------- items ---------- */
const WORDS = [
  [["Dusty","Plain","Old","Tiny","Bent","Soggy","Grey","Rusty","Cracked","Lost"],["Pebble","Button","Sock","Spoon","Coin","Stick","Cork","Nail","Leaf","Brick","Marble","Paperclip"]],
  [["Shiny","Lucky","Bouncy","Mossy","Polished","Fuzzy","Bright","Minty","Sturdy"],["Acorn","Feather","Shell","Key","Charm","Dice","Ribbon","Bell","Clover","Badge"]],
  [["Azure","Frosted","Glowing","Silver","Crystal","Storm","Tidal","Sapphire"],["Orb","Compass","Lantern","Amulet","Prism","Scroll","Gear","Totem","Ring"]],
  [["Arcane","Shadow","Void-Touched","Ember","Twilight","Phantom","Runic","Nebula"],["Blade","Crown","Grimoire","Mask","Relic","Sigil","Chalice","Talisman"]],
  [["Golden","Ancient","Royal","Solar","Dragon","Titan","Phoenix"],["Idol","Scepter","Egg","Throne Shard","Medallion","Horn","Crest","Heart"]],
  [["Blood","Inferno","Abyssal","Cursed","Eclipse","Chaos"],["Moon","Eye","Fang","Core","Rune","Star","Gate","Crown"]],
  [["Celestial","Seraphic","Holy","Radiant","Eternal","Halo"],["Wing","Light","Tear","Spark","Feather","Bloom","Choir"]],
  [["Hidden","Forbidden","Glitched","Encrypted","Whispering"],["Code","Door","Signal","Cipher","Archive","Echo"]],
  [["Impossible","Paradox","Infinite","Zero"],["Singularity","Clock","Universe","Equation","Dream"]],
  [["???","Nameless","Unseen","Unwritten"],["Thing","Fragment","Shape","Whisper"]]
];
const COUNTS = [40,34,30,28,24,22,18,14,8,5];
const SHAPES = ["gem","orb","star","crystal","coin","crown","shard","heart","moon","bolt","ring","cube"];
const LORE = [
  "Found at the bottom of a forgotten drawer.","Nobody knows who made it.","It hums quietly at night.",
  "Smells faintly of rain.","Older than it looks.","Collectors argue about this one.","Warm to the touch.",
  "Said to bring good luck.","It keeps changing color.","Was once owned by a king.","Might be alive.",
  "Do not look at it for too long.","It remembers every spin.","Glows brighter when you win."
];
const ITEMS = [];
const NEW_SHAPES = ["sword","shield","potion","skull","key","flame","snowflake","planet","trophy","mushroom","eye","feather"];
const OLD_TIER_COUNT = 10;   // tiers 0-9 keep their items and ids forever
(function build(){
  for(let t=0;t<OLD_TIER_COUNT;t++){
    const r = mulberry(1000+t*77), [adj,noun]=WORDS[t], used=new Set(), list=[];
    let guard=0;
    while(list.length<COUNTS[t] && guard++<5000){
      const nm = adj[Math.floor(r()*adj.length)]+" "+noun[Math.floor(r()*noun.length)];
      if(used.has(nm)) continue; used.add(nm);
      list.push({nm, f:0.6+r()*1.0, shape:SHAPES[Math.floor(r()*SHAPES.length)], hue:Math.floor(r()*360), lore:LORE[Math.floor(r()*LORE.length)]});
    }
    // weights ∝ 1/f, price ∝ f, scaled so the tier's average value stays TIERS[t].v
    const Z = list.reduce((s,x)=>s+1/x.f,0), c = Z/list.length;
    list.forEach((x,i)=>{
      ITEMS.push({id:ITEMS.length, t, name:x.nm, shape:x.shape, hue:x.hue, desc:x.lore,
        w:(1/x.f)/Z, price:Math.max(1,Math.round(TIERS[t].v*x.f*c)), ex:false});
    });
  }
  const EX = [
    ["Weekly Star",4,"star",50],["Calendar Crown",5,"crown",280],["Sunday Sun",5,"orb",40],["Loyal Heart",4,"heart",330],
    ["Rebirth Crest I",5,"crest",190],["Rebirth Crest II",6,"crest",160],["Rebirth Crest III",6,"crest",120],["Rebirth Crest IV",7,"crest",90],["Rebirth Crest V",7,"crest",300]
  ];
  EX.forEach(([nm,t,shape,hue])=>ITEMS.push({id:ITEMS.length,t,name:nm,shape:shape==="crest"?"crown":shape,hue,desc:"Exclusive. Cannot be rolled from machines.",w:0,price:Math.round(TIERS[t].v*1.5),ex:true}));
  // Update 10: EDE!!!! and Holy items (added after everything else so old item ids never change)
  const NEW=[
    [10,[["EDE!!!! Core","skull",0,"The game wasn't built to hold this."],["Broken Pixel Sword","sword",350,"It cuts through the screen."],["Red Static Eye","eye",355,"It blinks when you aren't looking."],["Error Flame","flame",5,"Burns at 404 degrees."],["Glitched Planet","planet",345,"A world that crashed."],["Corrupted Key","key",0,"Opens a door that shouldn't exist."]]],
    [11,[["Holy Halo","feather",48,"Light pours out of it."],["Shield of Dawn","shield",45,"Nothing can break it."],["Angel's Potion","potion",50,"One drop heals everything."],["Holy Snowflake","snowflake",52,"No two are ever the same."],["Golden Trophy of Heaven","trophy",46,"Given to the luckiest soul."]]]
  ];
  for(const [t,list] of NEW){
    const fs=[0.7,1.3,0.9,1.1,1.0,0.95].slice(0,list.length), Z=fs.reduce((a,f)=>a+1/f,0), c=Z/fs.length;
    list.forEach(([nm,shape,hue,desc],i)=>ITEMS.push({id:ITEMS.length,t,name:nm,shape,hue,desc,w:(1/fs[i])/Z,price:Math.round(TIERS[t].v*fs[i]*c),ex:false}));
  }
  // a few new-shape items for the crafter (Mythical to Undiscovered), so the new shapes show up more
  [["Crafted Mushroom Crown",5,"mushroom",120],["Forged Star Shield",6,"shield",200],["Crafter's Golden Key",7,"key",48],["Anvil-Born Planet",8,"planet",280],["Ever-Frost Snowflake",9,"snowflake",190]]
    .forEach(([nm,t,shape,hue])=>ITEMS.push({id:ITEMS.length,t,name:nm,shape,hue,desc:"Can only be made in the Crafter.",w:0,price:Math.round(TIERS[t].v*2),ex:true,craft:true}));
  // Update 11: Cosmic, Infinity, Omega, GODLY, ABTINIUM
  const NEW2=[
    [12,[["Star Whale Pearl","orb",225,"It sings to galaxies."],["Nebula Crown","crown",240,"Made of pure stardust."],["Comet Shard","shard",210,"Still burning from space."],["Black Hole Marble","planet",250,"Don't look inside."]]],
    [13,[["Infinity Loop","ring",285,"It never ends."],["Endless Hourglass","potion",300,"Time keeps going."],["Infinite Feather","feather",275,"Lighter than nothing."],["Forever Gem","gem",290,"Shines forever."]]],
    [14,[["Omega Blade","sword",210,"The final weapon."],["Chrome Skull","skull",200,"Cold, shiny and smart."],["Omega Shield","shield",205,"Blocks everything."],["Silver Singularity","orb",190,"Heavier than a sun."]]],
    [15,[["GODLY Trophy","trophy",35,"Only for gods."],["Sun Flame","flame",25,"Hotter than the sun."],["GODLY Crown","crown",40,"Rules everything."],["Thunder Key","key",45,"Opens the sky."]]],
    [16,[["ABTINIUM Core","cube",155,"The rarest thing in the universe."],["Abtin's Crown","crown",160,"Cool on rap, cool on spins."],["ABTINIUM Star","star",150,"It glows green and gold."]]]
  ];
  for(const [t,list] of NEW2){
    const fs=[0.8,1.2,1.0,0.9].slice(0,list.length), Z=fs.reduce((a,f)=>a+1/f,0), c=Z/fs.length;
    list.forEach(([nm,shape,hue,desc],i)=>ITEMS.push({id:ITEMS.length,t,name:nm,shape,hue,desc,w:(1/fs[i])/Z,price:Math.round(TIERS[t].v*fs[i]*c),ex:false,v2:true}));
  }
  // Update 11.2: Nebulon to MIESKOOOOO!!!!
  const NEW3=[
    [17,[["Nebulon Bloom","star",320,"A flower made of pink space dust."],["Nebulon Orb","orb",330,"Swirls like a tiny galaxy."],["Pink Nova","gem",315,"It exploded and came back."]]],
    [18,[["Quantum Cube","cube",185,"It's here and not here."],["Qubit Key","key",180,"Opens every door at once."],["Quantum Eye","eye",190,"It sees all outcomes."]]],
    [19,[["Eternal Flame","flame",50,"It has never gone out."],["Eternal Crown","crown",48,"Worn by time itself."],["Endless Coin","coin",52,"Always lands on heads."]]],
    [20,[["Paradox Clock","ring",270,"It ticks backwards."],["Paradox Potion","potion",265,"Drink it yesterday."],["Paradox Mask","skull",275,"It wears you."]]],
    [21,[["Supreme Sword","sword",15,"Only the supreme can lift it."],["Supreme Shield","shield",12,"Unbreakable. Literally."],["Supreme Trophy","trophy",18,"First place in everything."]]],
    [22,[["Ibski Skis","ski",200,"The fastest skis in the universe. ⛷️"],["Golden Ibski Goggles","ski",48,"See the whole mountain."],["Ibski Snowflake","snowflake",200,"From the top of Mount Ibski."]]],
    [23,[["Titan Hammer","bolt",85,"It shakes the ground."],["Titan Heart","heart",90,"Beats once a year."],["Titan Shard","shard",80,"Harder than diamond."]]],
    [24,[["Galaxion Planet","planet",255,"Has its own moons."],["Galaxion Ring","ring",250,"Made from a galaxy's edge."],["Star Map","feather",260,"Shows the way home."]]],
    [25,[["Hyper Bolt","bolt",325,"Faster than light."],["Hyper Mushroom","mushroom",320,"Do NOT eat it."],["Hyper Gem","gem",330,"Vibrates with power."]]],
    [26,[["ULTIMATE Crown","crown",0,"The crown of crowns."],["ULTIMATE Trophy","trophy",0,"You won the game. Almost."],["ULTIMATE Star","star",0,"Shines white-hot."]]],
    [27,[["MIESKOOOOO!!!! Core","cube",300,"MIESKOOOOO!!!! The last rarity."],["MIESKOOOOO's Crown","crown",300,"Only one person can wear it."],["The Final Spin","star",300,"There is nothing after this."]]]
  ];
  for(const [t,list] of NEW3){
    const fs=[0.8,1.2,1.0].slice(0,list.length), Z=fs.reduce((a,f)=>a+1/f,0), c=Z/fs.length;
    list.forEach(([nm,shape,hue,desc],i)=>ITEMS.push({id:ITEMS.length,t,name:nm,shape,hue,desc,w:(1/fs[i])/Z,price:Math.round(TIERS[t].v*fs[i]*c),ex:false,v2:true}));
  }
  // Update 13: December-only items. Only the Christmas Machine drops them.
  [[0,"Candy Cane","feather",355,"Peppermint flavor. Don't lick the screen."],[0,"Snowball","orb",200,"Perfect for throwing at your friends."],
   [1,"Gingerbread Heart","heart",28,"Smells like cookies."],[1,"Christmas Bell","ring",48,"Jingle jingle."],
   [2,"Mistletoe","feather",120,"Who's standing under it?"],[2,"Hot Cocoa","potion",25,"With extra marshmallows."],
   [3,"Present Box","cube",350,"What's inside? Nobody knows."],[3,"Christmas Ornament","orb",0,"Shiny and round."],
   [4,"Reindeer Bell","coin",45,"Rudolph lost it."],[5,"Santa's Hat","crown",0,"Still warm."],
   [6,"Golden Star Topper","star",48,"Sits on top of the tree."],[7,"Snow Globe","crystal",195,"A tiny winter inside."],
   [8,"North Pole Key","key",190,"Opens Santa's workshop."],[9,"Frozen Fireplace Flame","flame",200,"Cold fire. Somehow."],
   [11,"Angel Tree Topper","feather",50,"It glows on Christmas Eve."],[15,"Santa's Sleigh Trophy","trophy",0,"Fastest delivery in the world."],
   [22,"Ibski Christmas Skis","ski",120,"Ski down from the North Pole. ⛷️🎄"]]
    .forEach(([t,nm,shape,hue,desc])=>ITEMS.push({id:ITEMS.length,t,name:nm,shape,hue,desc:desc+" (December only)",w:0,price:Math.round(TIERS[t].v*1.3),ex:true,xmas:true}));
})();
const BY_TIER = TIERS.map((_,t)=>ITEMS.filter(i=>i.t===t && !i.ex));
const DAILY_EX = ["Weekly Star","Calendar Crown","Sunday Sun","Loyal Heart"].map(n=>ITEMS.find(i=>i.name===n).id);
const CREST = [1,2,3,4,5].map(k=>ITEMS.find(i=>i.name==="Rebirth Crest "+["I","II","III","IV","V"][k-1]).id);

/* ---------- odds ----------
   Common to Secret use the classic formula.
   Update 11.2: every rarity from Impossible up has a HOME machine where it is about 1 in 11,000
   (so it's the pity rarity there: 150 spins without it = guaranteed). Before its home machine it gets
   100x rarer for each rarity-step back, after it, it gets more common. So every rarity is POSSIBLE. */
const JACKPOT_FROM = 8;
const HOME = [40,60,80,100,170,250,340,450,600, 611,622,633,644,655,666,677,688,699,710,720];   // home machine (1-based) for Impossible ... MIESKOOOOO!!!!
const HOME_P = 9e-5;
let HOME_X = null;
function homeX(){ if(!HOME_X){ HOME_X=[Math.log10(12)].concat(HOME.map(m=>Math.log10(MLUCK[m-1]))); } return HOME_X; }
function tierDist(luck){
  const x = Math.log10(Math.max(1,luck)), hx = homeX(), n = hx.length-1;
  // u = how far along the home machines you are (u = k exactly on the home machine of jackpot rarity k)
  let u;
  if(x<=hx[1]) u = 1+(x-hx[1])/(hx[1]-hx[0]);
  else if(x>=hx[n]) u = n+(x-hx[n])/(hx[n]-hx[n-1]);
  else { let k=1; while(x>hx[k+1]) k++; u = k+(x-hx[k])/(hx[k+1]-hx[k]); }
  // jackpot rarities: exact chances, top rarity first (each is 100x rarer than the one below it); each takes at most 35% of what is left
  const P = new Array(TIERS.length).fill(0); let left = 1;
  for(let t=TIERS.length-1; t>=JACKPOT_FROM; t--){
    const k = t-JACKPOT_FROM+1, raw = HOME_P*Math.pow(100, u-k);
    P[t] = Math.min(raw, 0.35*left); left -= P[t];
  }
  // Common to Secret share the rest, like before
  const w = TIERS.slice(0,JACKPOT_FROM).map(t=>t.p*Math.pow(luck,t.a)), s = w.reduce((a,b)=>a+b,0);
  for(let t=0;t<JACKPOT_FROM;t++) P[t] = left*w[t]/s;
  return P;
}
/* Update 10 release switch (set by the online layer: on at release time, and always for owners) */
const FEATURES = {newTiers:true, u11:true, u13:false};
function setFeatures(f){ Object.assign(FEATURES,f); }
const maxRollTier = ()=> FEATURES.u11 ? TIERS.length-1 : FEATURES.newTiers ? 11 : 9;
function machineDist(m, luck){
  const d = tierDist(luck), max = Math.min(MACHINES[m].maxTier, maxRollTier());
  let s = 0; for(let t=0;t<=max;t++) s += d[t];
  return d.map((p,t)=> t<=max ? p/s : 0);
}
function niceRound(x){ if(x<100) return Math.round(x); const e=Math.pow(10,Math.floor(Math.log10(x))-1); return Math.round(x/e)*e; }

/* ---------- machines ---------- */
const MNAMES = ["Classic","Wooden Wheel","Old Classic","Copper Coil","Lucky Clover","Bronze Bell","Golden","Candy Crank","Arcade Neon","Ocean Pearl",
  "Diamond","Frostbite","Jungle Drum","Thunder Box","Volcano","Corrupted","Pixel Storm","Crystal Cave","Clockwork","Shadow Lantern",
  "Galaxy","Nebula Drift","Solar Flare","Comet Chaser","Black Ice","VOID","Abyss Engine","Dragon Hoard","Phantom Opera","Titan Forge",
  "Quantum Loop","Rainbow Rift","Hyperdrive","Celestial Choir","GODLIKE","Omega Core","Dimension Gate","Starforger","Time Breaker","UNKNOWN",
  "Glitchwave","Eclipse Throne","Infinity Spiral","Multiverse","Paradox Prism","Reborn Altar","Ascension","Eternal Furnace","Oblivion","THE IMPOSSIBLE",
  // Update 10: machines #51-#100
  "Beyond","Crimson Static","Error 404","Neon Abyss","Shattered Sky","Quantum Furnace","Echo Chamber","Starless Night","Prism Breaker","Void Walker",
  "Sunforge","Hollow Crown","Data Storm","Frozen Time","Rift Engine","Lucky Lightning","Chaos Clock","Mirror World","Gravity Well","Phantom Core",
  "Celestial Gate","Dragon's Eye","Infinity Forge","Cosmic Ocean","Glitch Throne","Aurora Engine","Black Sun","Dream Weaver","Nova Burst","Silent Storm",
  "Titan's Heart","Echoes of EDE","Rainbow Abyss","Overclock","Heavenly Wheel","Shadow Monarch","Galaxy Brain","Ultra Instinct","Final Frontier","Reality Bender",
  "Halo Engine","EDE!!!! Machine","Divine Spiral","Angel's Wheel","Eternity","Omniverse","The Creator","Holy Light","Absolute Zero","THE BEYOND"];
const MLUCK = [1,1.5,2,2.5,3,4,5,6,7,8,10,12,14,17,20,25,30,35,40,45,50,60,70,80,90,100,125,150,175,200,250,300,350,400,500,600,700,800,900,1000,1250,1500,2000,2500,3000,4000,5000,6500,8000,10000];
for(let i=1;i<=50;i++){ const x=12500*Math.pow(800,(i-1)/49), e=Math.pow(10,Math.floor(Math.log10(x))-1); MLUCK.push(Math.round(x/e)*e); }
// Update 11: machines #101-#600 (12,000,000x up to 1,000,000,000,000x luck)
const NAMES2 = ["THE IMPOSSIBLE"].concat(MNAMES.slice(50,99));
for(let k=0;k<500;k++){
  MNAMES.push(k===499 ? "THE ABTINIUM" : NAMES2[k%50]+" "+(2+Math.floor(k/50)));
  const x=1.2e7*Math.pow(1e12/1.2e7,k/499), e=Math.pow(10,Math.floor(Math.log10(x))-1); MLUCK.push(Math.round(x/e)*e);
}
// Update 11.2: machines #601-#720 (luck up to 1,000,000,000,000,000,000x)
for(let k=500;k<620;k++){
  MNAMES.push(k===565 ? "THE IBSKI" : k===619 ? "THE MIESKOOOOO" : NAMES2[k%50]+" "+(2+Math.floor(k/50)));
  const x=1e12*Math.pow(10,6*(k-499)/120), e=Math.pow(10,Math.floor(Math.log10(x))-1); MLUCK.push(Math.round(x/e)*e);
}
const ANIMS = ["reel","wheel","flip","pulse","glitch","orbit","drop","bounce"];
const MACHINES = MNAMES.map((name,i)=>{
  const luck = MLUCK[i], d = tierDist(luck);
  let ev = 0; for(let t=0;t<(i>=100?TIERS.length:i>=50?12:8);t++) ev += d[t]*TIERS[t].v;
  const price = i===0 ? 0 : niceRound(ev/PRICE_EDGE);   // Classic is free, but only drops Common to Epic
  return {i, name, luck, price, maxTier: i===0 ? 3 : TIERS.length-1, unlock: i===0?0:niceRound(price*12), rebirth: i>=100 ? 10+Math.floor((i-100)/20) : i>=95 ? i-89 : i>=50 ? 5 : i>=45 ? i-44 : 0,
    hue:(i*47+260)%360, hue2:(i*47+320)%360, anim:ANIMS[i%ANIMS.length], frame:["round","square","hex"][i%3]};
});

/* ---------- random ---------- */
let rand = function(){
  if (typeof crypto!=="undefined" && crypto.getRandomValues){
    const a = new Uint32Array(2); crypto.getRandomValues(a);
    return (a[0]*2097152 + (a[1]>>>11)) / 9007199254740992;  // 53-bit
  }
  return Math.random();
};
function setRand(f){ rand=f; }

function pickTier(dist, minTier){
  let total=0; for(let t=minTier;t<dist.length;t++) total+=dist[t];
  let x = rand()*total;
  for(let t=minTier;t<dist.length;t++){ x-=dist[t]; if(x<0) return t; }
  return dist.length-1;
}
function pickItem(t){
  const list = BY_TIER[t]; let x=rand();
  for(const it of list){ x-=it.w; if(x<0) return it; }
  return list[list.length-1];
}

/* ---------- state ---------- */
function newState(nick){
  return {v:1, id:(typeof crypto!=="undefined"&&crypto.randomUUID)?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2),
    nick, created:Date.now(), money:0, free:10, inv:{}, found:{}, machine:0, unlocked:[0], xp:0, wipe:WIPE,
    pity:{}, rebirths:0, ach:{}, titles:["Newbie"], title:"Newbie", avatar:0,
    stats:{spins:0, earned:0, sold:0, best:-1, bestId:-1, emergency:0, trades:0},
    daily:{last:null, day:0, streak:0}, boost:{mult:1, until:0}, lastEmergency:0, collRewards:[],
    auto:{stop:6, sell:[true,false,false,false,false,false,false,false,false,false]},
    settings:{music:.35, sfx:.7, mute:false, shake:true, reduce:false, theme:"purple", annSound:true, tradeFrom:"all", autoSpeed:50, rarityPop:true, antiStop:false, annShow:[true,true,true,true,true,true]},
    escrow:null, tradeLog:[]};
}
function baseOdds(id){ const it=ITEMS[id]; if(!it) return 0; const d=tierDist(1)[it.t]; return it.ex? 1/d : 1/(d*it.w); }
function rebirthCost(n){ return 1e6*Math.pow(5,n); }
function collectionPct(s){ const all=ITEMS.filter(i=>!i.xmas).length; return Object.keys(s.found).filter(k=>ITEMS[+k]&&!ITEMS[+k].xmas).length/all; }   // December items don't count
const COLL_MILESTONES = [[.1,"+5% luck"],[.25,"+5% luck"],[.5,"+10% luck"],[.75,"+10% luck"],[1,"+25% luck"]];
const COLL_BONUS = [.05,.05,.10,.10,.25];
function collBonus(s){ let b=0; s.collRewards.forEach(i=>b+=COLL_BONUS[i]); return b; }
function boostMult(s,now){ return s.boost && s.boost.until>now ? s.boost.mult : 1; }
/* worldwide modifiers set by owner events / server luck (filled in by the online layer) */
const WORLD = {luck:1, free:false, money:1, secret:0};
function setWorld(w){ WORLD.luck=w.luck||1; WORLD.free=!!w.free; WORLD.money=w.money||1; WORLD.secret=w.secret||0; }
function fx(s){ return s.adminFx||{}; }
const rbLuck = ()=> FEATURES.u11 ? 1.0 : REBIRTH_LUCK;          // Update 11: +100% luck per rebirth (was +50%)
const rbMoney = s=> FEATURES.u11 ? 1+0.25*s.rebirths : 1;         // Update 11: +25% sell money per rebirth
function luckBonus(s,now){ return (1+rbLuck()*s.rebirths)*(1+collBonus(s))*(1+COLL_TIER_LUCK*((s.collTiers||[]).length))*boostMult(s,now)*WORLD.luck*(fx(s).luck||1)*petLuck(s)*sodaMult(s,now); }

/* ---------- 2.0 fresh start ----------
   Update 12 (RNG Simulator 2.0) resets everyone's progress ONE time. Saves from before have no "wipe" value (or an older one).
   Change WIPE only if you ever want another full reset. */
const WIPE="2.0";
function wipeIfOld(s){
  if(s.wipe===WIPE) return false;
  const keep={id:s.id, nick:s.nick, created:s.created, settings:s.settings};
  const fresh=newState(s.nick);
  for(const k of Object.keys(s)) delete s[k];
  Object.assign(s,fresh,{id:keep.id||fresh.id, created:keep.created||fresh.created, wipe:WIPE, justWiped:true});
  if(keep.settings) s.settings={...fresh.settings,...keep.settings};
  return true;
}

/* ---------- Levels & XP (Update 12) ----------
   You get XP for spinning, selling, daily rewards, playing, finding new items and more.
   Levels unlock the tabs one by one, so new players aren't flooded with 17 tabs at once. */
const xpNeed = L => Math.round(15*Math.pow(L,1.6));          // XP to go from level L to L+1
function xpLevel(xp){ let L=1, left=xp||0; while(left>=xpNeed(L) && L<999){ left-=xpNeed(L); L++; } return {level:L, into:left, need:xpNeed(L)}; }
function xpTotalFor(L){ let t=0; for(let i=1;i<L;i++) t+=xpNeed(i); return t; }
// which level unlocks which tab (and Auto Spin, which is a button on the Spin page)
const LEVEL_UNLOCKS = [
  {lv:2,  k:"machines",     n:"Machines"},
  {lv:3,  k:"auto",         n:"Auto Spin"},
  {lv:3,  k:"daily",        n:"Daily Rewards"},
  {lv:4,  k:"collection",   n:"Collection"},
  {lv:5,  k:"achievements", n:"Achievements"},
  {lv:6,  k:"shop",         n:"Shop"},
  {lv:8,  k:"rebirth",      n:"Rebirth"},
  {lv:9,  k:"friends",      n:"Friends"},
  {lv:10, k:"trade",        n:"Trade"},
  {lv:10, k:"chat",         n:"Chat"},
  {lv:12, k:"crafter",      n:"Crafter"},
  {lv:14, k:"pets",         n:"Spin Pets"},
];
const unlockLevel = k => { const u=LEVEL_UNLOCKS.find(x=>x.k===k); return u?u.lv:1; };
const isUnlocked = (s,k) => xpLevel(s.xp).level >= unlockLevel(k);
// Old saves from before levels: give them Level 15 so they keep every tab they already had
function fixLevels(s){ if(s.xp==null){ s.xp = (s.stats&&s.stats.spins>0) ? xpTotalFor(15) : 0; return true; } return false; }
function addXp(s,n){ const before=xpLevel(s.xp).level; s.xp=(s.xp||0)+Math.max(0,Math.round(n)); const after=xpLevel(s.xp).level; if(n>0) questEvent(s,"xp",Math.round(n));
  const unlocked=LEVEL_UNLOCKS.filter(u=>u.lv>before && u.lv<=after); return {up:after>before, from:before, to:after, unlocked}; }

/* ---------- Soda Shop (Update 11.3) ----------
   The shop restocks every 5 minutes. EVERYONE sees the same stock, because every game works it out from the clock
   with the same "seed" (no server needed, so it uses no Firebase at all). Each player can buy up to the stock amount.
   Prices are counted in spins of your best unlocked machine, so they're fair at every level.
   Only the strongest active soda counts (they don't stack), but drinking the same soda again adds more time. */
const SODAS=[
  {id:"lucky",   n:"Lucky Soda",          mult:1.25, sec:300, spins:150,   chance:1,    q:[3,6], c:"#5bff9c", d:"+25% luck for 5 minutes"},
  {id:"fizzy",   n:"Fizzy Fortune",       mult:1.5,  sec:300, spins:300,   chance:0.8,  q:[2,5], c:"#4fc3ff", d:"+50% luck for 5 minutes"},
  {id:"super",   n:"Super Soda",          mult:2,    sec:180, spins:600,   chance:0.5,  q:[1,4], c:"#c86bff", d:"2x luck for 3 minutes"},
  {id:"mega",    n:"Mega Soda",           mult:3,    sec:180, spins:1200,  chance:0.25, q:[1,3], c:"#ff9f1c", d:"3x luck for 3 minutes"},
  {id:"golden",  n:"Golden Soda",         mult:5,    sec:120, spins:2500,  chance:0.1,  q:[1,2], c:"#ffd54a", d:"5x luck for 2 minutes"},
  {id:"rainbow", n:"Rainbow Soda",        mult:10,   sec:60,  spins:5000,  chance:0.04, q:[1,1], c:"#ff4fd8", d:"10x luck for 1 minute"},
  {id:"mies",    n:"MIESKOOOOO!!!! Soda", mult:25,   sec:60,  spins:12000, chance:0.015, q:[1,1], c:"#ff00ff", d:"25x luck for 1 minute"},
];
const SHOP_EVERY=300000;
function seeded(a){ return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function shopWindow(now){ return Math.floor(now/SHOP_EVERY); }
function shopStock(win){
  const r=seeded(Math.imul(win,2654435761)^0x5EED); const out=[];
  for(const d of SODAS){ const roll=r(), qr=r(); if(roll<d.chance) out.push({id:d.id,q:d.q[0]+Math.floor(qr*(d.q[1]-d.q[0]+1))}); }
  return out;
}
const sodaById=id=>SODAS.find(d=>d.id===id);
function sodaPrice(s,id){ const best=Math.max(25,...s.unlocked.map(i=>MACHINES[i].price)); return Math.round(best*sodaById(id).spins); }
function shopBought(s,win,id){ return s.shop&&s.shop.win===win ? (s.shop.b[id]||0) : 0; }
function buySoda(s,id,win){
  const st=shopStock(win).find(x=>x.id===id); if(!st) return {ok:false,reason:"not in stock"};
  if(shopBought(s,win,id)>=st.q) return {ok:false,reason:"sold out"};
  const price=sodaPrice(s,id); if(s.money<price) return {ok:false,reason:"money"};
  s.money-=price; if(!s.shop||s.shop.win!==win) s.shop={win,b:{}}; s.shop.b[id]=(s.shop.b[id]||0)+1;
  s.sodaInv=s.sodaInv||{}; s.sodaInv[id]=(s.sodaInv[id]||0)+1; return {ok:true,price};
}
function drinkSoda(s,id,now){
  if(!s.sodaInv||!(s.sodaInv[id]>0)) return {ok:false};
  s.sodaInv[id]--; s.sodasDrunk=(s.sodasDrunk||0)+1; questEvent(s,"soda",1); s.sodas=s.sodas||{}; s.sodas[id]=Math.max(now,s.sodas[id]||0)+sodaById(id).sec*1000; return {ok:true};
}
function sodaMult(s,now){ let m=1; if(s.sodas) for(const id in s.sodas){ if(s.sodas[id]>now){ const d=sodaById(id); if(d&&d.mult>m) m=d.mult; } } return m; }
function effLuck(s,m,now){ return MACHINES[m].luck*luckBonus(s,now); }
function capacity(s){ return BASE_CAPACITY + CAP_PER_REBIRTH*s.rebirths; }
function invCount(s){ let n=0; for(const k in s.inv) n+=s.inv[k].q; return n; }
function pityTier(dist){ // lowest rarity whose "this or better" chance is 1 in 10,000 or rarer on this machine
  let tail=0; const tails=[];
  for(let t=dist.length-1;t>=0;t--){ tail+=dist[t]; tails[t]=tail; }
  for(let t=1;t<dist.length;t++) if(dist[t]>0 && tails[t]<=1/10000) return t;
  for(let t=dist.length-1;t>=0;t--) if(dist[t]>0) return t;
  return dist.length-1;
}
function addItem(s,id,now){
  const k=String(id);
  if(!s.inv[k]) s.inv[k]={q:0, at:now, fav:false, lock:false};
  s.inv[k].q++; s.inv[k].at=now;
  s.found[k]=(s.found[k]||0)+1;
  const it=ITEMS[id];
  if(it.t>s.stats.best || (it.t===s.stats.best && it.price>(ITEMS[s.stats.bestId]||{price:0}).price)){ s.stats.best=it.t; s.stats.bestId=id; }
}
function canAfford(s,m){ if(!s.unlocked.includes(m)) return false; if(MACHINES[m].price===0 || WORLD.free || fx(s).inf) return true; return (s.useFree && s.free>0) || s.money>=MACHINES[m].price; }
function cheapestOpen(s){ return Math.min(...s.unlocked.map(m=>MACHINES[m].price)); }
function isBankrupt(s){ return s.free<=0 && s.money<cheapestOpen(s) && invCount(s)===0; }

/* one spin: returns {ok, reason, item, tier, cost, pity, autoSold, full} — mutates state */
function spin(s, now, opts){
  opts=opts||{};
  const m=s.machine, M=MACHINES[m];
  if(!s.unlocked.includes(m)) return {ok:false, reason:"locked"};
  let cost=0, usedFree=false;
  if(opts.emergency){ if(m!==0) return {ok:false,reason:"emergency only on Classic"}; }
  else if(M.price===0 || WORLD.free || fx(s).inf){ /* free machine, Free Spins event or owner infinite spins */ }
  else if(s.useFree && s.free>0){ s.free--; usedFree=true; }   // free spins only when the player turned them on
  else if(s.money>=M.price){ s.money-=M.price; cost=M.price; }
  else return {ok:false, reason:"money"};
  let dist=machineDist(m,effLuck(s,m,now));
  if(usedFree){ let z=0; for(let i=0;i<=3;i++) z+=dist[i]; dist=dist.map((p,i)=>i<=3?p/z:0); }   // free spins: Common to Epic only
  let t, it;
  const forced = fx(s).force;
  if(forced!=null && ITEMS[forced]){ it=ITEMS[forced]; t=it.t; s.adminFx.force=null; }
  else if(WORLD.secret && rand()<WORLD.secret){ t=7; it=pickItem(7); }
  else {
    // Pity (Update 11): after 1000 spins on a machine without this machine's pity rarity, the next spin is guaranteed to be that rarity or better
    const usePity = FEATURES.u11 && !usedFree, pt = usePity ? pityTier(dist) : 0, pc = s.pity[m]||0;
    const guaranteed = usePity && pc+1 >= PITY_SPINS;
    t = pickTier(dist, guaranteed ? pt : 0); it = pickItem(t);
    if(usePity) s.pity[m] = t>=pt ? 0 : pc+1;
    var pityHit = guaranteed;
  }
  s.stats.spins++;
  if(M.luck<=2 && dist[t]*it.w<=1e-4) s.ach_lucky=true;
  addItem(s,it.id,now);
  const mut=rollMutation(s,it.id); questSpin(s,it,mut,!!opts.autoSell);
  let autoSold=false, full=false;
  const k=String(it.id);
  if(invCount(s)>capacity(s) && !s.inv[k].lock){ full=true; }
  if((opts.autoSell && s.auto.sell[t] && !s.inv[k].lock && !s.inv[k].fav && mut==null) || full){ sell(s,it.id,1); autoSold=true; }   // mutated items are never auto-sold
  return {ok:true, item:it, tier:t, cost, usedFree, autoSold, full, mut, guaranteed: typeof pityHit!=="undefined" && pityHit};
}
function sell(s,id,qty,mutIdx){
  const k=String(id), e=s.inv[k]; if(!e || e.lock) return 0;
  let units;   // normal ones are sold first, so mutated ones are kept as long as possible
  if(mutIdx!=null){ qty=Math.min(qty,(e.m&&e.m[mutIdx])||0); if(qty<=0) return 0; units=qty*MUTATIONS[mutIdx].m; e.m[mutIdx]-=qty; if(!e.m[mutIdx]) delete e.m[mutIdx]; }
  else{ qty=Math.min(qty,e.q); if(qty<=0) return 0; const normal=e.q-mutSum(e); units=Math.min(qty,normal); let left=qty-units;
    if(left>0){ for(const i of Object.keys(e.m||{}).map(Number).sort((a,b)=>MUTATIONS[a].m-MUTATIONS[b].m)){ const n=Math.min(left,e.m[i]); units+=n*MUTATIONS[i].m; e.m[i]-=n; if(!e.m[i]) delete e.m[i]; left-=n; if(!left) break; } } }
  const gain=Math.round(ITEMS[id].price*units*WORLD.money*rbMoney(s)*petMoney(s));
  e.q-=qty; if(e.q<=0) delete s.inv[k];
  questEvent(s,"sell",gain);
  s.money+=gain; s.stats.earned+=gain; s.stats.sold+=qty;
  return gain;
}
function sellAll(s, filterFn){
  let gain=0;
  for(const k of Object.keys(s.inv)){ const e=s.inv[k]; if(e.lock||e.fav) continue; if(filterFn && !filterFn(ITEMS[+k])) continue; const n=e.q-mutSum(e); if(n>0) gain+=sell(s,+k,n); }   // Sell All keeps mutated items
  return gain;
}
function invValue(s){ let v=0; for(const k in s.inv){ const e=s.inv[k]; let u=e.q-mutSum(e); for(const i in (e.m||{})) u+=e.m[i]*MUTATIONS[i].m; v+=ITEMS[+k].price*u; } return v; }
const machineOpen = m => m<50 || (m<100 && FEATURES.newTiers) || FEATURES.u11;
function unlockMachine(s,m){
  const M=MACHINES[m]; if(!M||!machineOpen(m)) return {ok:false,reason:"soon"};
  if(s.unlocked.includes(m)) return {ok:false,reason:"already"};
  if(s.rebirths<M.rebirth) return {ok:false,reason:"rebirth"};
  if(s.money<M.unlock) return {ok:false,reason:"money"};
  s.money-=M.unlock; s.unlocked.push(m); return {ok:true};
}
function emergencySpin(s,now){
  if(!isBankrupt(s)) return {ok:false,reason:"not bankrupt"};
  if(now-s.lastEmergency<30000) return {ok:false,reason:"cooldown", wait:Math.ceil((30000-(now-s.lastEmergency))/1000)};
  s.lastEmergency=now; s.stats.emergency++; s.machine=0;
  return spin(s,now,{emergency:true});
}
function rebirth(s){
  const need=rebirthCost(s.rebirths);
  if(s.money<need) return {ok:false};
  s.rebirths++;
  // reset: money, inventory (locked items are kept), unlocked machines, pity
  const kept={}; for(const k in s.inv) if(s.inv[k].lock) kept[k]=s.inv[k];
  s.inv=kept; s.money=0; s.pity={}; s.free=Math.max(s.free,10);
  // Update 11: keep your first (rebirths x 10) machines
  s.unlocked = FEATURES.u11 ? s.unlocked.filter(m=>m<s.rebirths*10) : [0]; if(!s.unlocked.includes(0)) s.unlocked.unshift(0); s.machine=0;
  const titles=["Reborn","Twice Reborn","Thrice Reborn","Ascended","Eternal"];
  if(s.rebirths<=5){ const tt=titles[s.rebirths-1]; if(!s.titles.includes(tt)) s.titles.push(tt); addItem(s,CREST[s.rebirths-1],Date.now()); }
  else { const tt="Reborn x"+s.rebirths; if(!s.titles.includes(tt)) s.titles.push(tt); }
  return {ok:true};
}

/* daily rewards — uses the device date (server time comes with online play) */
function dayKey(d){ return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function bestOpenPrice(s){ return Math.max(...s.unlocked.map(m=>MACHINES[m].price)); }
const DAILY = [
  {txt:"5 free spins", give:(s)=>{s.free+=5}},
  {txt:"Money: 20 spins of your best machine", give:(s)=>{const g=bestOpenPrice(s)*20; s.money+=g; s.stats.earned+=g}},
  {txt:"2x luck for 10 minutes", give:(s,now)=>{s.boost={mult:2,until:now+600000}}},
  {txt:"10 free spins", give:(s)=>{s.free+=10}},
  {txt:"Money: 50 spins of your best machine", give:(s)=>{const g=bestOpenPrice(s)*50; s.money+=g; s.stats.earned+=g}},
  {txt:"3x luck for 15 minutes", give:(s,now)=>{s.boost={mult:3,until:now+900000}}},
  {txt:"Exclusive item + 15 free spins", give:(s,now)=>{s.free+=15; addItem(s,DAILY_EX[Math.floor(s.daily.streak/7)%DAILY_EX.length],now)}}
];
function dailyState(s,date){
  const today=dayKey(date), y=new Date(date); y.setDate(y.getDate()-1);
  const broken = s.daily.last && s.daily.last!==today && s.daily.last!==dayKey(y);
  return {canClaim: s.daily.last!==today, day: broken?0:s.daily.day, broken};
}
function claimDaily(s,date){
  const st=dailyState(s,date); if(!st.canClaim) return {ok:false};
  if(st.broken){ s.daily.day=0; s.daily.streak=0; }
  const d=s.daily.day; DAILY[d].give(s,date.getTime());
  s.daily.last=dayKey(date); s.daily.day=(d+1)%7; s.daily.streak++; questEvent(s,"daily",1);
  return {ok:true, day:d};
}


/* ================= Update 13 (early access) ================= */
/* ---------- Mutations: 1 in 40 spins, the item gets a mutation that makes it worth more ---------- */
// [name, value multiplier, color, effect]
const MUTATIONS=[["Shiny",1.5,"#fff7b0","glow"],["Sparkly",1.5,"#ffe1fb","glow"],["Glossy",1.6,"#e8f6ff","glow"],["Dusty",1.6,"#c9b48a","dull"],["Mossy",1.7,"#5fd16b","glow"],
 ["Sandy",1.7,"#f2d17a","dull"],["Bubbly",1.8,"#8fe9ff","glow"],["Silver",1.8,"#d9e2ea","metal"],["Rusty",1.9,"#c0612b","dull"],["Frozen",2,"#9fe6ff","frost"],
 ["Golden",2,"#ffd23f","gold"],["Burning",2,"#ff6a1f","fire"],["Wet",2,"#3fa8ff","glow"],["Muddy",2.1,"#7a5532","dull"],["Electric",2.2,"#fff23b","zap"],
 ["Toxic",2.2,"#7dff3b","glow"],["Windy",2.3,"#d4fff6","glow"],["Candy",2.4,"#ff7ad1","glow"],["Frosty",2.5,"#c8f2ff","frost"],["Neon",2.5,"#ff3df2","glow"],
 ["Pixel",2.5,"#55ff99","glitch"],["Ghostly",2.6,"#d0d6ff","ghost"],["Bouncy",2.7,"#ff9a3b","bounce"],["Cursed",2.8,"#9b30ff","dark"],["Spooky",3,"#ff8c1a","dark"],
 ["Lucky",3,"#2bd96b","glow"],["Crystal",3,"#a8f0ff","metal"],["Shadow",3,"#6a5acd","dark"],["Magma",3.2,"#ff3d00","fire"],["Stormy",3.3,"#7fa6ff","zap"],
 ["Starry",3.5,"#fff","glow"],["Diamond",3.5,"#b9f2ff","metal"],["Rainbow",4,"#ff00ff","rainbow"],["Glitched",4,"#00ffd5","glitch"],["Holy",4.5,"#fff4c2","gold"],
 ["Void",5,"#3a0066","dark"],["Cosmic",5,"#b26bff","rainbow"],["Plasma",5.5,"#ff4fd8","zap"],["Ancient",6,"#d8b26e","dull"],["Royal",6,"#ffcf3f","gold"],
 ["Christmas",6,"#ff3b3b","glow"],["Nuclear",7,"#b6ff00","zap"],["Galactic",7.5,"#7a5cff","rainbow"],["Inverted",8,"#ffffff","invert"],["Celestial",9,"#9ad7ff","gold"],
 ["Quantum",10,"#00e5ff","glitch"],["Abyssal",11,"#001a66","dark"],["Eternal",12,"#ffb347","fire"],["Prismatic",13,"#ffffff","rainbow"],["Infinity",15,"#c86bff","rainbow"],
 ["Omega",18,"#e0e0e0","metal"],["GODLY",20,"#ffd700","gold"],["ABTINIUM",25,"#00ffa3","glow"],["Ibski",30,"#bfe9ff","frost"],["Supreme",40,"#ff2d55","fire"],
 ["MIESKOOOOO!!!!",100,"#ff00ff","rainbow"]].map(([n,m,c,fx],i)=>({i,n,m,c,fx,w:1/Math.pow(m,2.2)}));
const MUT_CHANCE=1/40;
const MUT_W=MUTATIONS.reduce((a,x)=>a+x.w,0);
function mutSum(e){ let n=0; if(e&&e.m) for(const i in e.m) n+=e.m[i]; return n; }
function mutTrim(s){ for(const k in s.inv){ const e=s.inv[k]; let over=mutSum(e)-e.q; if(over<=0) continue;   // after trades and crafting: never more mutated than you have
  for(const i of Object.keys(e.m).map(Number).sort((a,b)=>MUTATIONS[a].m-MUTATIONS[b].m)){ const n=Math.min(over,e.m[i]); e.m[i]-=n; if(!e.m[i]) delete e.m[i]; over-=n; if(!over) break; } } }
function mutOdds(i){ return MUT_CHANCE*MUTATIONS[i].w/MUT_W; }
function rollMutation(s,id){
  if(!FEATURES.u13 || rand()>=MUT_CHANCE) return null;
  let x=rand()*MUT_W, pick=MUTATIONS.length-1; for(const m of MUTATIONS){ x-=m.w; if(x<0){ pick=m.i; break; } }
  const e=s.inv[String(id)]; e.m=e.m||{}; e.m[pick]=(e.m[pick]||0)+1;
  s.mutFound=s.mutFound||{}; s.mutFound[pick]=(s.mutFound[pick]||0)+1;
  return pick;
}

/* ---------- Daily Quests: 3 a day, the same kinds for everyone, goals fit your progress ---------- */
const QUEST_KINDS=[
  {k:"spin",  txt:n=>`Spin ${n} times`,                 n:s=>[50,100,200]},
  {k:"tier",  txt:(n)=>`Find a ${TIERS[n].n} item or better`, n:s=>{ const b=Math.max(2,s.stats.best); return [Math.max(2,b-3),Math.max(2,b-2),Math.max(3,b-1)]; }},
  {k:"sell",  txt:n=>`Sell items for $${fmtShort(n)}`,  n:s=>{ const p=Math.max(100,bestOpenPrice(s)); return [p*10,p*25,p*60].map(niceRound); }},
  {k:"newitem",txt:n=>`Find ${n} new item${n>1?"s":""}`, n:s=>[1,2,3]},
  {k:"mut",   txt:n=>`Get ${n} mutated item${n>1?"s":""}`, n:s=>[1,2,3]},
  {k:"xp",    txt:n=>`Earn ${n} XP`,                    n:s=>[40,80,150]},
  {k:"auto",  txt:n=>`Do ${n} spins with Auto Spin`,    n:s=>[30,75,150], need:"auto"},
  {k:"soda",  txt:n=>`Drink ${n} soda${n>1?"s":""}`,    n:s=>[1,1,2], need:"shop"},
  {k:"daily", txt:n=>`Claim your daily reward`,         n:s=>[1,1,1], need:"daily"},
];
const QUEST_REWARD=[{xp:30,free:5},{xp:60,free:10},{xp:120,free:20}];
function fmtShort(n){ const u=["","K","M","B","T","Qa","Qi","Sx","Sp","Oc","No","Dc"]; let i=0; while(n>=1000&&i<u.length-1){ n/=1000; i++; } return (n<10&&i?n.toFixed(1):Math.round(n))+u[i]; }
function questsFor(s,date){
  const day=dayKey(date);
  if(s.quests && s.quests.day===day) return s.quests;
  let seed=0; for(const ch of day) seed=seed*31+ch.charCodeAt(0)|0;
  const r=seeded(seed), pool=QUEST_KINDS.slice(), list=[];
  while(list.length<3 && pool.length){ const q=pool.splice(Math.floor(r()*pool.length),1)[0];
    const kind=(q.need && !isUnlocked(s,q.need)) ? QUEST_KINDS[0] : q;    // locked tab? then a spin quest instead
    if(list.some(x=>x.k===kind.k)) continue;
    list.push({k:kind.k, n:kind.n(s)[list.length], p:0, claimed:false}); }
  while(list.length<3) list.push({k:"spin",n:[50,100,200][list.length],p:0,claimed:false});
  s.quests={day,list,bonus:false}; return s.quests;
}
function questText(q){ const k=QUEST_KINDS.find(x=>x.k===q.k); return k?k.txt(q.n):q.k; }
function questDone(q){ return q.k==="tier" ? q.p>=1 : q.p>=q.n; }
function questSpin(s,it,mut,auto){ if(!FEATURES.u13) return; questEvent(s,"spin",1); questEvent(s,"tier",it.t); if(s.found[it.id]===1) questEvent(s,"newitem",1); if(mut!=null) questEvent(s,"mut",1); if(auto) questEvent(s,"auto",1); }
function questEvent(s,k,amt){   // something happened: spin, tier (amt = tier), sell (amt = money), newitem, mut, xp, auto, soda, daily
  if(!FEATURES.u13 || !s.stats) return false; questsFor(s,new Date()); let ch=false;
  for(const q of s.quests.list){ if(q.k!==k || q.claimed || questDone(q)) continue;
    if(k==="tier"){ if(amt>=q.n){ q.p=1; ch=true; } } else { q.p=Math.min(q.n,q.p+(amt||1)); ch=true; } }
  return ch;
}
function claimQuest(s,i,now){
  const q=s.quests&&s.quests.list[i]; if(!q||q.claimed||!questDone(q)) return null;
  q.claimed=true; const rw=QUEST_REWARD[i]; s.free+=rw.free; s.questsDone=(s.questsDone||0)+1;
  let bonus=false; if(!s.quests.bonus && s.quests.list.every(x=>x.claimed)){ s.quests.bonus=true; bonus=true; if(!(s.boost&&s.boost.until>now&&s.boost.mult>=2)) s.boost={mult:2,until:now+600000}; }
  return {xp:rw.xp, free:rw.free, bonus};
}

/* ---------- Collection rewards: find every item of a rarity -> +2% luck, a profile picture and a banner ---------- */
const COLL_TIER_LUCK=0.02;
function collTierCount(s,t){ const list=BY_TIER[t]; return {have:list.filter(i=>s.found[i.id]).length, all:list.length}; }
function checkCollTiers(s){
  if(!FEATURES.u13) return []; s.collTiers=s.collTiers||[]; const got=[];
  for(let t=0;t<TIERS.length;t++){ if(s.collTiers.includes(t)) continue; const c=collTierCount(s,t); if(c.all>0 && c.have>=c.all){ s.collTiers.push(t); got.push(t); } }
  return got;
}

/* ---------- More titles ---------- */
const TITLES2=[
  ["Lucky Beginner",s=>s.stats.spins>=100],["Spin Addict",s=>s.stats.spins>=10000],["Spin Machine",s=>s.stats.spins>=100000],
  ["Millionaire",s=>s.stats.earned>=1e6],["Billionaire",s=>s.stats.earned>=1e9],["Trillionaire",s=>s.stats.earned>=1e12],["Too Rich",s=>s.stats.earned>=1e30],
  ["Level 10",s=>xpLevel(s.xp).level>=10],["Level 25",s=>xpLevel(s.xp).level>=25],["Level 50",s=>xpLevel(s.xp).level>=50],["Level 100",s=>xpLevel(s.xp).level>=100],
  ["Mutant",s=>Object.keys(s.mutFound||{}).length>=1],["Mad Scientist",s=>Object.keys(s.mutFound||{}).length>=15],["Mutation Master",s=>Object.keys(s.mutFound||{}).length>=40],
  ["Quest Starter",s=>(s.questsDone||0)>=3],["Quest Hero",s=>(s.questsDone||0)>=30],["Quest Legend",s=>(s.questsDone||0)>=150],
  ["Collector",s=>(s.collTiers||[]).length>=1],["Super Collector",s=>(s.collTiers||[]).length>=10],["Museum Owner",s=>(s.collTiers||[]).length>=25],
  ["Holy Hunter",s=>s.stats.best>=11],["ABTINIUM Hunter",s=>s.stats.best>=16],["Ibski Hunter",s=>s.stats.best>=22],["MIESKOOOOO Finder",s=>s.stats.best>=27],
  ["Soda Lover",s=>(s.sodasDrunk||0)>=10],["Pet Lover",s=>Object.keys(s.pets||{}).length>=10],["Machine Hoarder",s=>s.unlocked.length>=100],
  ["Christmas Spirit",s=>ITEMS.some(i=>i.xmas&&s.found[i.id])],["Santa's Helper",s=>ITEMS.filter(i=>i.xmas).every(i=>s.found[i.id])],
];
function checkTitles(s){ if(!FEATURES.u13) return []; const got=[]; for(const [n,test] of TITLES2){ if(!s.titles.includes(n) && test(s)){ s.titles.push(n); got.push(n); } } return got; }

/* ---------- Christmas event: a free machine, Common to Ibski, with December-only items ---------- */
const XMAS_FROM=Date.UTC(2026,11,18,16,0,0), XMAS_TO=Date.UTC(2026,11,31,23,0,0);   // Dec 18 17:00 to Jan 1 00:00, Stockholm time
const XMAS_ITEMS=ITEMS.filter(i=>i.xmas), XMAS_MAX=22, XMAS_LUCK=25, XMAS_GAP=1200;
const xmasLive=now=> now>=XMAS_FROM && now<XMAS_TO;
function xmasDist(s,now){ const d=tierDist(XMAS_LUCK*luckBonus(s,now)); let z=0; for(let t=0;t<=XMAS_MAX;t++) z+=d[t]; return d.map((p,t)=>t<=XMAS_MAX?p/z:0); }
function xmasSpin(s,now){
  if(!FEATURES.u13 || !xmasLive(now)) return {ok:false,reason:"closed"};
  if(now-(s.xmasLast||0)<XMAS_GAP) return {ok:false,reason:"wait"};
  s.xmasLast=now; const dist=xmasDist(s,now), t=pickTier(dist,0);
  const xs=XMAS_ITEMS.filter(i=>i.t===t);
  const it = xs.length && rand()<0.45 ? xs[Math.floor(rand()*xs.length)] : pickItem(t);
  s.stats.spins++; s.xmasSpins=(s.xmasSpins||0)+1; addItem(s,it.id,now); const mut=rollMutation(s,it.id); questSpin(s,it,mut,false);
  return {ok:true,item:it,tier:t,mut,dist};
}

/* collection rewards */
function checkCollection(s){
  const pct=collectionPct(s), got=[];
  COLL_MILESTONES.forEach(([p],i)=>{ if(pct>=p && !s.collRewards.includes(i)){ s.collRewards.push(i); got.push(i); } });
  return got;
}

/* achievements: [id, name, description, test, reward {money, free, title}] */
const ACH = [
  ["spin1","First Spin","Spin any machine once.",s=>s.stats.spins>=1,{free:3}],
  ["spin100","Getting Warmed Up","Spin 100 times.",s=>s.stats.spins>=100,{free:10}],
  ["spin1k","Spin Addict","Spin 1,000 times.",s=>s.stats.spins>=1000,{free:25}],
  ["spin10k","10,000 Spins","Spin 10,000 times.",s=>s.stats.spins>=10000,{free:100,title:"Spinmaster"}],
  ["rare","First Rare Item","Get a Rare item.",s=>s.stats.best>=2,{money:200}],
  ["epic","First Epic","Get an Epic item.",s=>s.stats.best>=3,{money:1500}],
  ["leg","First Legendary","Get a Legendary item.",s=>s.stats.best>=4,{money:15000,title:"Legend"}],
  ["myth","Mythical Moment","Get a Mythical item.",s=>s.stats.best>=5,{free:25}],
  ["div","Touched by Light","Get a Divine item.",s=>s.stats.best>=6,{free:50,title:"Divine"}],
  ["secret","Shhh...","Get a Secret item.",s=>s.stats.best>=7,{free:75,title:"Secret Keeper"}],
  ["imp","The Impossible Discovery","Get an Impossible item.",s=>s.stats.best>=8,{free:200,title:"The Impossible"}],
  ["und","Into the Unknown","Get an Undiscovered item.",s=>s.stats.best>=9,{free:500,title:"???"}],
  ["ede","EDE!!!!","Get an EDE!!!! item.",s=>s.stats.best>=10,{free:1000,title:"EDE!!!!"}],
  ["holy","Holy Moly","Get a Holy item.",s=>s.stats.best>=11,{free:2500,title:"Holy One"}],
  ["pet1","Pet Owner","Spin your first pet.",s=>(s.stats.petSpins||0)>=1,{free:25}],
  ["abt","ABTINIUM!!!","Get an ABTINIUM item.",s=>s.stats.best>=16,{free:10000,title:"ABTINIUM"}],
  ["m600","Machine God","Unlock all 600 machines.",s=>s.unlocked.length>=600,{free:5000,title:"Machine God"}],
  ["ibski","Ski Season ⛷️","Get an Ibski item.",s=>s.stats.best>=22,{free:20000,title:"Ibski"}],
  ["mies","MIESKOOOOO!!!!","Get a MIESKOOOOO!!!! item.",s=>s.stats.best>=27,{free:50000,title:"MIESKOOOOO"}],
  ["m720","The Final Machine","Unlock all 720 machines.",s=>s.unlocked.length>=720,{free:20000,title:"Final Boss"}],
  ["craft1","First Craft","Combine two items in the Crafter.",s=>(s.stats.crafts||0)>=1,{free:50}],
  ["craft50","Master Crafter","Craft 50 times.",s=>(s.stats.crafts||0)>=50,{free:250,title:"Master Crafter"}],
  ["mil","Millionaire","Have $1,000,000 at once.",s=>s.money>=1e6,{free:20,title:"Millionaire"}],
  ["bil","Billionaire","Have $1,000,000,000 at once.",s=>s.money>=1e9,{free:100,title:"Billionaire"}],
  ["earn1m","Big Seller","Earn $1,000,000 in total.",s=>s.stats.earned>=1e6,{free:15}],
  ["lucky","Lucky Player","Get an item rarer than 1 in 10,000 on one of the first 3 machines.",s=>!!s.ach_lucky,{free:30,title:"Lucky"}],
  ["m10","Machine Collector","Unlock 10 machines.",s=>s.unlocked.length>=10,{free:15}],
  ["m45","Machine Master","Unlock 45 machines.",s=>s.unlocked.length>=45,{free:60,title:"Machine Master"}],
  ["m100","Machine Legend","Unlock all 100 machines.",s=>s.unlocked.length>=100,{free:1000,title:"Machine Legend"}],
  ["reb1","First Rebirth","Rebirth once.",s=>s.rebirths>=1,{free:20}],
  ["reb5","Five Lives","Rebirth 5 times.",s=>s.rebirths>=5,{free:100}],
  ["col25","Collector","Discover 25% of all items.",s=>collectionPct(s)>=.25,{free:20,title:"Collector"}],
  ["col50","Archivist","Discover 50% of all items.",s=>collectionPct(s)>=.5,{free:50}],
  ["col100","Complete Collector","Discover every item.",s=>collectionPct(s)>=1,{free:500,title:"Completionist"}],
  ["trade1","First Trade","Complete a trade with another player.",s=>s.stats.trades>=1,{free:10}],
  ["trade25","Master Trader","Complete 25 trades.",s=>s.stats.trades>=25,{free:50,title:"Master Trader"}],
  ["daily7","Loyal Spinner","Claim daily rewards 7 days in a row.",s=>s.daily.streak>=7,{free:25}],
  ["lock","Safety First","Lock an item.",s=>Object.values(s.inv).some(e=>e.lock),{money:50}]
];
function checkAch(s){
  const got=[];
  for(const [id,name,,test,rw] of ACH){
    if(s.ach[id]) continue;
    if(test(s)){ s.ach[id]=Date.now(); got.push({id,name,rw}); if(s.xp!=null) s.xp+=10;   // +10 XP per achievement
      if(rw.money){s.money+=rw.money; s.stats.earned+=rw.money}
      if(rw.free) s.free+=rw.free;
      if(rw.title && !s.titles.includes(rw.title)) s.titles.push(rw.title);
    }
  }
  return got;
}

/* ---------- trading escrow (items you offer leave your inventory until the trade ends) ---------- */
function escrowStart(s,tid){ if(s.escrow && s.escrow.tid!==tid) return false; if(!s.escrow) s.escrow={tid,items:{},money:0}; return true; }
function escrowAdd(s,id,q){
  const k=String(id), e=s.inv[k]; if(!s.escrow||!e||e.lock||e.q-mutSum(e)<q||q<=0) return false;   // mutated items can't be traded
  e.q-=q; if(e.q<=0) delete s.inv[k];
  s.escrow.items[k]=(s.escrow.items[k]||0)+q; return true;
}
function escrowRemove(s,id,q){
  const k=String(id); if(!s.escrow||!(s.escrow.items[k]>=q)||q<=0) return false;
  s.escrow.items[k]-=q; if(!s.escrow.items[k]) delete s.escrow.items[k];
  if(!s.inv[k]) s.inv[k]={q:0,at:Date.now(),fav:false,lock:false}; s.inv[k].q+=q; return true;
}
function escrowMoney(s,x){
  x=Math.floor(Number(x)); if(!s.escrow||!isFinite(x)||x<0) return false;
  const pool=s.money+s.escrow.money; if(x>pool) return false;
  s.money=pool-x; s.escrow.money=x; return true;
}
function escrowReturn(s){ if(!s.escrow) return; for(const k in s.escrow.items) escrowRemove(s,+k,s.escrow.items[k]); s.money+=s.escrow.money; s.escrow=null; }
function validOffer(o){
  if(!o||typeof o!=="object") return {items:{},money:0};
  const items={}; const src=o.items||{};
  for(const k in src){ const id=+k, q=Math.floor(+src[k]); if(ITEMS[id] && q>0 && q<1e6) items[String(id)]=q; }
  let money=Math.floor(+o.money||0); if(!isFinite(money)||money<0) money=0;
  return {items, money};
}
function escrowFinish(s,received,partnerNick,now){
  if(!s.escrow) return false;
  const gave={items:s.escrow.items, money:s.escrow.money};
  const got=validOffer(received);
  for(const k in got.items) for(let i=0;i<got.items[k];i++) addItem(s,+k,now);
  s.money+=got.money; s.stats.trades++;
  s.tradeLog.unshift({at:now, with:partnerNick, gave, got}); s.tradeLog=s.tradeLog.slice(0,50);
  s.escrow=null; return true;
}
function offerValue(o){ let v=o.money||0; for(const k in (o.items||{})) v+=(ITEMS[+k]?ITEMS[+k].price:0)*o.items[k]; return v; }

/* ---------- Crafter: 2 items of the same rarity + $10M -> 1 random item of the next rarity ---------- */
const CRAFTER_UNLOCK = 1e9, CRAFT_COST = 1e7;
function unlockCrafter(s){ if(s.crafter) return {ok:false,reason:"already"}; if(s.money<CRAFTER_UNLOCK) return {ok:false,reason:"money"}; s.money-=CRAFTER_UNLOCK; s.crafter=true; return {ok:true}; }
function craftable(it){ return it && !it.ex && it.t < TIERS.length-1 && (it.t+1)<=maxRollTier(); }
function craft(s,a,b,now){
  if(!s.crafter) return {ok:false,reason:"locked"};
  const A=ITEMS[a], B=ITEMS[b];
  if(!craftable(A)||!craftable(B)) return {ok:false,reason:"item"};
  if(A.t!==B.t) return {ok:false,reason:"rarity"};
  const ea=s.inv[String(a)], eb=s.inv[String(b)];
  if(!ea||!eb||ea.lock||eb.lock) return {ok:false,reason:"own"};
  if(a===b && ea.q<2) return {ok:false,reason:"own"};
  if(s.money<CRAFT_COST) return {ok:false,reason:"money"};
  s.money-=CRAFT_COST;
  for(const id of [a,b]){ const e=s.inv[String(id)]; e.q--; if(e.q<=0) delete s.inv[String(id)]; }
  const t=A.t+1;
  // small chance of a special crafted item (only made in the Crafter)
  const special=ITEMS.filter(i=>i.craft&&i.t===t);
  const it = special.length && rand()<0.08 ? special[Math.floor(rand()*special.length)] : pickItem(t);
  addItem(s,it.id,now); s.stats.crafts=(s.stats.crafts||0)+1;
  return {ok:true,item:it,tier:t};
}

/* ---------- Spin Pets ---------- */
const PET_UNLOCK=1e9, PET_SPIN=1e6, PET_SLOTS=3, TURBO_COSTS=[2.5e7,5e7,1e8], TURBO_MAX=3, TURBO_OLD=[2.5e7,5e7,1e8,2e8,4e8,8e8,1.6e9,3.2e9,6.4e9,1.28e10], TURBO_COST=2.5e7, TURBO2_COST=5e7, TRADE_COOLDOWN=60000;
const PET_NAMES=[
  [["Rat","🐀"],["Pigeon","🐦"],["Frog","🐸"],["Snail","🐌"]],
  [["Cat","🐱"],["Dog","🐶"],["Bunny","🐰"],["Duck","🦆"]],
  [["Fox","🦊"],["Owl","🦉"],["Penguin","🐧"],["Turtle","🐢"]],
  [["Wolf","🐺"],["Panda","🐼"],["Tiger","🐯"],["Shark","🦈"]],
  [["Lion","🦁"],["Eagle","🦅"],["Dolphin","🐬"]],
  [["Unicorn","🦄"],["Griffin","🦅"],["Kraken","🐙"]],
  [["Angel Cat","😇"],["Holy Owl","🦉"]],
  [["Shadow Fox","🦊"],["Secret Bat","🦇"]],
  [["Glitch Dog","🐕"]],[["Void Whale","🐋"]],[["EDE!!!! Monkey","🐒"]],[["Holy Dragon","🐉"]],
  [["Star Whale","🐳"]],[["Infinity Snake","🐍"]],[["Omega Wolf","🐺"]],[["GODLY Phoenix","🔥"]],[["Abtin's Pet","👑"]]
];
const PET_LUCK=[1.05,1.1,1.2,1.35,1.6,2,2.6,3.5,5,7,10,15,25,40,70,120,250];
const PET_MONEY=[1.05,1.1,1.15,1.25,1.4,1.7,2.1,2.8,4,6,9,14,22,35,60,100,200];
const PETS=[]; PET_NAMES.forEach((list,t)=>list.forEach(([n,e])=>PETS.push({id:PETS.length,t,name:n,icon:e,luck:PET_LUCK[t],money:PET_MONEY[t],price:Math.round(TIERS[t].v*2)})));
const PETS_BY_TIER=TIERS.map((_,t)=>PETS.filter(p=>p.t===t));
function petLuck(s){ let m=1; for(const id of (s.equip||[])) if(PETS[id]) m*=PETS[id].luck; return m; }
function petMoney(s){ let m=1; for(const id of (s.equip||[])) if(PETS[id]) m*=PETS[id].money; return m; }
function unlockPets(s){ if(s.petsOn) return {ok:false}; if(s.money<PET_UNLOCK) return {ok:false,reason:"money"}; s.money-=PET_UNLOCK; s.petsOn=true; s.pets=s.pets||{}; s.equip=s.equip||[]; return {ok:true}; }
function petDist(s,now){ let d=tierDist(luckBonus(s,now)); const max=maxRollTier(); let z=0; for(let i=0;i<=max;i++) z+=d[i]; return d.map((p,i)=>i<=max?p/z:0); }
function spinPet(s,now){
  if(!s.petsOn) return {ok:false,reason:"locked"};
  if(s.money<PET_SPIN) return {ok:false,reason:"money"};
  s.money-=PET_SPIN;
  const d=petDist(s,now); let t=pickTier(d,0); while(!PETS_BY_TIER[t].length) t--;
  const list=PETS_BY_TIER[t], pet=list[Math.floor(rand()*list.length)];
  s.pets[pet.id]=(s.pets[pet.id]||0)+1; s.stats.petSpins=(s.stats.petSpins||0)+1;
  if(!s.petBest || pet.t>PETS[s.petBest].t) s.petBest=pet.id;
  return {ok:true,pet,odds:d[t]/list.length};
}
function equipPet(s,id){ s.equip=s.equip||[]; const have=(s.pets||{})[id]||0, used=s.equip.filter(x=>x===id).length;
  if(s.equip.length>=PET_SLOTS || used>=have) return false; s.equip.push(id); return true; }
function unequipPet(s,id){ const i=(s.equip||[]).indexOf(id); if(i<0) return false; s.equip.splice(i,1); return true; }
function sellPet(s,id,q){ const have=(s.pets||{})[id]||0, used=(s.equip||[]).filter(x=>x===id).length, can=Math.min(q,have-used);
  if(can<=0) return 0; s.pets[id]-=can; if(!s.pets[id]) delete s.pets[id]; const g=PETS[id].price*can; s.money+=g; s.stats.earned+=g; return g; }
// Turbo I to Turbo III: I = 200% speed, II = 300%, III = 300% and 3 spins at once (Turbo IV to X were removed in 11.1)
const turboLv = s => Math.min(TURBO_MAX, s.turboLv!=null ? s.turboLv : (s.turbo2?2:s.turbo?1:0));
// Players who bought Turbo IV to X get that money back once
function turboRefund(s){ if(s.turboLv==null||s.turboLv<=TURBO_MAX) return 0; let r=0; for(let i=TURBO_MAX;i<s.turboLv;i++) r+=TURBO_OLD[i]; s.money+=r; s.turboLv=TURBO_MAX; return r; }
function buyTurbo2(s){ return buyTurbo(s); }
const maxSpeed = s => turboLv(s)>=2 ? 300 : turboLv(s)===1 ? 200 : 100;
const turboBatch = s => turboLv(s)>=3 ? turboLv(s) : 1;
function buyTurbo(s){ const lv=turboLv(s); if(lv>=TURBO_MAX) return {ok:false,reason:"max"}; const c=TURBO_COSTS[lv]; if(s.money<c) return {ok:false,reason:"money"}; s.money-=c; s.turboLv=lv+1; s.turbo=true; if(s.turboLv>=2) s.turbo2=true; return {ok:true,level:s.turboLv}; }

/* owner commands sent to a player's inbox */
function applyCmd(s,c,now){
  const n=Math.floor(+c.amount||0);
  switch(c.type){
    case "money": s.money=Math.max(0,s.money+n); if(n>0) s.stats.earned+=n; return n>=0?"An owner gave you "+fmt(n)+"!":"An owner removed "+fmt(-n)+" from you.";
    case "item": { const it=ITEMS[+c.itemId]; if(!it) return ""; const q=Math.max(1,Math.min(1000,n||1)); for(let i=0;i<q;i++) addItem(s,it.id,now); return "An owner gave you "+it.name+" x"+q+"!"; }
    case "removeItem": { const it=ITEMS[+c.itemId], e=s.inv[String(c.itemId)]; if(!it||!e) return ""; const q=Math.min(e.q,Math.max(1,n||1)); e.q-=q; if(e.q<=0) delete s.inv[String(c.itemId)]; return "An owner removed "+it.name+" x"+q+"."; }
    case "rebirths": { const q=Math.max(1,Math.min(100,n||1)); s.rebirths+=q; return "An owner gave you "+q+" rebirth"+(q>1?"s":"")+"!"; }
    case "force": { const it=ITEMS[+c.itemId]; if(!it) return ""; s.adminFx=s.adminFx||{}; s.adminFx.force=it.id; return ""; }
    case "removePfp": return "";
    case "free": { const q=Math.max(1,Math.min(100000,n||1)); s.free+=q; return "An owner gave you "+q+" free spins!"; }
    default: return "";
  }
}
function unlockAll(s){ for(let i=0;i<MACHINES.length;i++) if(!s.unlocked.includes(i)) s.unlocked.push(i); }

function fmt(n){
  if(n<1000) return "$"+(Math.round(n*100)/100).toLocaleString("en-US");
  if(n>=1e51) return "$"+n.toExponential(2).replace("e+","e");
  const u=[[1e48,"Qid"],[1e45,"Qad"],[1e42,"Td"],[1e39,"Dd"],[1e36,"Ud"],[1e33,"Dc"],[1e30,"No"],[1e27,"Oc"],[1e24,"Sp"],[1e21,"Sx"],[1e18,"Qi"],[1e15,"Q"],[1e12,"T"],[1e9,"B"],[1e6,"M"],[1e3,"K"]];
  for(const [v,s] of u) if(n>=v) return "$"+parseFloat((n/v).toFixed(n/v>=100?0:n/v>=10?1:2))+s;
}
function oneIn(p){
  if(p<=0) return "never";
  const x=1/p;
  if(x<1.05) return "always";
  if(x<10) return "1 in "+x.toFixed(1).replace(/\.0$/,"");
  if(x<1e6) return "1 in "+Math.round(x).toLocaleString("en-US");
  if(x>=1e36) return "1 in 10^"+Math.round(Math.log10(x));
  const u=[[1e33,"decillion"],[1e30,"nonillion"],[1e27,"octillion"],[1e24,"septillion"],[1e21,"sextillion"],[1e18,"quintillion"],[1e15,"quadrillion"],[1e12,"trillion"],[1e9,"billion"],[1e6,"million"]];
  for(const [v,s] of u) if(x>=v*0.9995) return "1 in "+(x/v).toFixed(x/v>=100?0:1).replace(/\.0$/,"")+" "+s;
}

return {TIERS,ITEMS,BY_TIER,MACHINES,ACH,DAILY,COLL_MILESTONES,PITY_SPINS,tierDist,machineDist,pityTier,newState,spin,sell,sellAll,invValue,invCount,capacity,
  unlockMachine,emergencySpin,isBankrupt,rebirth,rebirthCost,dailyState,claimDaily,checkCollection,checkAch,collectionPct,collBonus,
  luckBonus,effLuck,boostMult,canAfford,fmt,oneIn,setRand,addItem,dayKey,REBIRTH_LUCK,baseOdds,WORLD,setWorld,applyCmd,unlockAll,
  escrowStart,escrowAdd,escrowRemove,escrowMoney,escrowReturn,escrowFinish,validOffer,offerValue,
  FEATURES,setFeatures,maxRollTier,machineOpen,rbLuck,rbMoney,
  WIPE,wipeIfOld,
  xpNeed,xpLevel,xpTotalFor,LEVEL_UNLOCKS,unlockLevel,isUnlocked,fixLevels,addXp,
  MUTATIONS,MUT_CHANCE,mutSum,mutTrim,mutOdds,rollMutation,QUEST_KINDS,QUEST_REWARD,questsFor,questText,questDone,questEvent,claimQuest,fmtShort,
  COLL_TIER_LUCK,collTierCount,checkCollTiers,TITLES2,checkTitles,XMAS_FROM,XMAS_TO,XMAS_ITEMS,XMAS_MAX,XMAS_GAP,xmasLive,xmasDist,xmasSpin,
  SODAS,SHOP_EVERY,shopWindow,shopStock,sodaPrice,shopBought,buySoda,drinkSoda,sodaMult,
  PETS,PET_UNLOCK,PET_SPIN,PET_SLOTS,TURBO_COST,TURBO2_COST,TURBO_COSTS,TURBO_MAX,turboRefund,turboLv,turboBatch,buyTurbo2,maxSpeed,TRADE_COOLDOWN,petLuck,petMoney,unlockPets,petDist,spinPet,equipPet,unequipPet,sellPet,buyTurbo,unlockCrafter,craft,craftable,CRAFTER_UNLOCK,CRAFT_COST,NEW_SHAPES};
})();
if (typeof module!=="undefined") module.exports=G;
