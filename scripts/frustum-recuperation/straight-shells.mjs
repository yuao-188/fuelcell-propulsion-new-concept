/** Front fan duct, upgraded interstage warm-retention split valves (Vs1~Vs3),
 *  12-lobe thermal mixers, and aft convergent thrust-recovery tail nozzle. */
export function buildStraightShells(ctx, linerCutters = [], extraGuide1Cut = null) {
  const {P, M, CS, union, cylinder, revolved, polar, add, sector} = ctx;
  const os=P.outerShell, R=os.radius, bore=R-os.wall, wall=P.interstage.wall;
  const penetrationCut=Array.isArray(linerCutters)
    ? (linerCutters.length?union(linerCutters):null) : linerCutters;
  const profile=[[os.front,R],[os.rear,R]];
  const smooth=t=>t*t*(3-2*t);
  const emit=(id,name,color,solid,finish='machined-aluminium')=>
    add(id,name,'outerShell',color,solid,{clip:true,metallic:.86,roughness:.32,finish});
  const ring=(a,b,outer,inner)=>revolved([[a,outer],[b,outer]],outer-inner);

  const flangeFront=os.rear-12;
  const flange=revolved([[flangeFront,R],[flangeFront+1,R+3],
    [flangeFront+6,R+17],[flangeFront+8,R+19],[os.rear,R+19]],x=>{
    if(x<=flangeFront+1)return R+(x-flangeFront)*3-bore;
    if(x<=flangeFront+6)return R+3+(x-flangeFront-1)*14/5-bore;
    return R+Math.min(19,17+x-flangeFront-6)-bore;
  });
  const holes=[];
  for(let i=0;i<24;i++){
    const a=7.5+15*i,r=R+12;
    holes.push(cylinder(polar(flangeFront-.1,r,a),polar(os.rear+.1,r,a),2.4,2.4,24));
  }
  emit('outer-shell-joint-flange','前涵道后端加强法兰','#bdc7ce',flange.subtract(union(holes)));

  const ears=[];
  for(const a of [80,280]){
    const foot=sector(306,344,R-2.6,R+4,a-3,a+3);
    const web=M.cube([7,32,14],true).translate([325,R+19,0]).rotate([a,0,0]);
    const eye=cylinder(polar(321.5,R+32,a),polar(328.5,R+32,a),12,12,48);
    const hole=cylinder(polar(321.3,R+32,a),polar(328.7,R+32,a),5,5,32);
    ears.push(union([foot,web,eye]).subtract(hole));
  }
  const mountingEars=union(ears);
  emit('outer-shell','银灰风扇涵道','#a8b4bc',
    ring(os.front+8,flangeFront,R,bore).subtract(mountingEars),'casing-satin');
  emit('outer-shell-rims','前进口精加工口沿','#d1d9de',ring(os.front,os.front+8,R,bore));
  emit('outer-shell-mounting-ears','前涵道双侧安装耳座','#aebbc4',mountingEars);

  const support=P.statorSupport;
  add('stator-support','后静叶短支承环','statorSupport','#95a5af',
    ring(support.front,support.rear,support.radius,support.inner),
    {clip:true,metallic:.81,roughness:.3});

  // Radial hydrogen supply crossing clearance at junctionX (Stage 2-3 gap, 135 deg)
  const teeX = P.stacks[P.hydrogen.sideSupply.mountStage - 1].rear + P.hydrogen.sideSupply.junctionOffset;
  const h2CrossingGuard = cylinder(polar(teeX, 28, P.hydrogen.headerAngle), polar(teeX, 270, P.hydrogen.headerAngle), 8.5, 8.5, 36);
  const safePipeClearance = penetrationCut ? union([penetrationCut, h2CrossingGuard]) : h2CrossingGuard;

  const guides=[], cavities=[];
  for(let k=0;k<P.stacks.length-1;k++) {
    const a=P.stacks[k],b=P.stacks[k+1],start=a.rear,end=b.front;
    const radius0=(a.rearOuter??a.outer)+wall,radius1=b.inner-P.interstage.linerClearance;
    const linerRear=(b.rearInner??b.inner)-P.interstage.linerClearance;
    const rGuideAt = x => {
      const t = Math.max(0, Math.min(1, (x - start) / (end - start)));
      return radius0 + (radius1 - radius0) * smooth(t);
    };
    const p=[[start,radius0]];
    for(let j=1;j<=32;j++) {
      const t=j/32;p.push([start+(end-start)*t,radius0+(radius1-radius0)*smooth(t)]);
    }
    p.push([b.rear,linerRear]);
    let solid=revolved(p,wall);

    // 10 warm-air retention bypass windows in interstage guide cone (x = end-36 .. end-24)
    const winLo = end - 36, winHi = end - 24;
    const winCuts = [];
    for (let w = 0; w < 12; w++) {
      const ang = 15 + w * 30;
      if ([135, 225].includes(ang)) continue;
      winCuts.push(sector(winLo, winHi, rGuideAt(winHi) - 8, rGuideAt(winLo) + 6, ang - 8, ang + 8));
    }
    if (winCuts.length) solid = solid.subtract(union(winCuts));
    if (penetrationCut) solid = solid.subtract(penetrationCut);
    if (k === 0 && extraGuide1Cut) solid = solid.subtract(extraGuide1Cut);

    add(`interstage-guide-${k+1}`,`第${k+1}级冷却分流导流罩与中心隔离筒`,'interstageGuide','#73858e',solid,
      {clip:true,stage:k+2,metallic:.79,roughness:.3,finish:'satin-aluminium'});

    // Annular Sliding Split-Valve Ring Vs(k+1) seated outside the mixing windows (0.4 mm radial clearance)
    const vsLo = winLo - 2.0, vsHi = winLo + 5.5;
    const vsProf = [
      [vsLo, rGuideAt(vsLo) + 2.2],
      [vsHi, rGuideAt(vsHi) + 2.2],
    ];
    let vsRing = revolved(vsProf, 1.5).subtract(safePipeClearance);
    add(`interstage-split-valve-vs-${k+1}`, `第${k+1}-${k+2}级间暖风留用分流环阀 Vs${k+1}`, 'recuperationValves', '#c9a252', vsRing,
      { clip: true, stage: k + 2, metallic: 0.89, roughness: 0.25, valveRole: `Vs${k+1}` });

    // 12-Lobe Sinusoidal Static Thermal Mixer ahead of downstream stack b (x = end-20 .. end-11)
    const mixLo = end - 20, mixHi = end - 11;
    const rMixIn = rGuideAt(mixLo) + 6.5;
    const rMixOut = b.outer - 10.5;
    const rMixMid = (rMixIn + rMixOut) * 0.5;
    const rMixAmp = (rMixOut - rMixIn) * 0.40;
    const lobes = 12;
    const samples = 192;
    const outerLoop = [], innerLoop = [];
    for (let s = 0; s < samples; s++) {
      const th = (s / samples) * Math.PI * 2;
      const rWave = rMixMid + rMixAmp * Math.cos(lobes * th);
      outerLoop.push([-(rWave + 0.85) * Math.sin(th), (rWave + 0.85) * Math.cos(th)]);
      innerLoop.push([-(rWave - 0.85) * Math.sin(th), (rWave - 0.85) * Math.cos(th)]);
    }
    const mixerCS = new CS([outerLoop, innerLoop.reverse()]);
    let mixerSolid = mixerCS.extrude(mixHi - mixLo).rotate([0, 90, 0]).translate([mixLo, 0, 0]);
    mixerCS.delete();
    const rTroughInner = rMixMid - rMixAmp;
    const hubRing = ring(mixLo, mixHi, rTroughInner + 0.35, rTroughInner - 1.35);
    mixerSolid = union([mixerSolid, hubRing]).subtract(safePipeClearance);
    add(`interstage-lobed-mixer-${k+1}`, `第${k+2}级前波瓣冷热静态掺混环`, 'interstageMixer', '#8ca4b1', mixerSolid,
      { clip: true, stage: k + 2, metallic: 0.87, roughness: 0.28 });

    guides.push({from:k+1,to:k+2,front:start,contractionEnd:end,rear:b.rear,
      radialStart:radius0,radialEnd:radius1,linerRearRadius:linerRear,wall,axialGap:end-start,
      linerToCellsClearance:b.inner-radius1,rearLinerToCellsClearance:(b.rearInner??b.inner)-linerRear});
    cavities.push({front:end,rear:b.rear,innerRadius:Math.min(radius1,linerRear)-wall,
      frontInnerRadius:radius1-wall,rearInnerRadius:linerRear-wall});
  }
  const last=P.stacks.at(-1), finalProfile=[];
  const lastOuter=last.rearOuter??last.outer;
  for(let j=0;j<=40;j++) { const t=j/40; finalProfile.push([last.rear+P.interstage.tailGuideLength*t,lastOuter+wall+(140-lastOuter-wall)*smooth(t)]); }
  let final=revolved(finalProfile,wall);
  if(penetrationCut)final=final.subtract(penetrationCut);
  add('final-exhaust-guide','末级冷却排气收集尾罩','interstageGuide','#73858e',final,{clip:true,stage:P.stacks.length,metallic:.79,roughness:.3});

  // Aft Convergent Thermal-Thrust Recovery Tail Nozzle (x = last.rear+133 .. last.rear+185, r = 139.6 -> 122 mm)
  const nozStart = last.rear + P.interstage.tailGuideLength + 1.5;
  const nozEnd = nozStart + 52;
  const nozProfile = [];
  for (let j = 0; j <= 20; j++) {
    const t = j / 20;
    nozProfile.push([nozStart + (nozEnd - nozStart) * t, 139.6 + (122.0 - 139.6) * smooth(t)]);
  }
  let tailNozzle = revolved(nozProfile, 1.8);
  if (penetrationCut) tailNozzle = tailNozzle.subtract(penetrationCut);
  add('thermal-thrust-tail-nozzle', '尾部收敛混排热推力回收喷管', 'tailNozzle', '#90a3ae', tailNozzle,
    { clip: true, metallic: 0.88, roughness: 0.27, finish: 'machined-aluminium' });

  return {profile,guides,cavities,removedOverallInnerShell:true,statorSupport:support,
    straightBore:2*bore,length:os.rear-os.front,rearFlange:[flangeFront,os.rear],
    fanTipClearance:os.radius-os.wall-P.fan.radius};
}
