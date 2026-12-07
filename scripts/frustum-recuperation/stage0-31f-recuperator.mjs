/**
 * Scheme A2: 31F-style Annular Serpentine-Coil Air-to-Air Recuperator (Stage 0),
 * Closed-Cathode Helical Coil Thermal Conditioner + 3-Way Valve (Vr),
 * Twin Insulated Hot-Cooling-Air Return Ducts + Butterfly Control Valves (V0).
 *
 * Designed for 40 kW / 6000 m (-24°C) / PR = 2.44 frustum fuel-cell engine.
 */
export function buildStage0Recuperator(ctx) {
  const { M, CS, P, union, cylinder, revolved, sector, polar, tubePath, roundPath, add } = ctx;

  const coilFinish = { clip: true, metallic: 0.88, roughness: 0.26, finish: 'motor-copper-windings' };
  const shroudFinish = { clip: true, metallic: 0.86, roughness: 0.30, finish: 'machined-aluminium' };
  const pipeFinish = { clip: true, metallic: 0.58, roughness: 0.33 };
  const valveFinish = { clip: true, metallic: 0.90, roughness: 0.25, finish: 'machined-aluminium' };

  // =========================================================================
  // 1. Stage 0 Annular Shrouds & 31F Serpentine Multi-Wave Coil Matrix
  //    Axial window: x = 576 .. 688 (ahead of Stage 1 front = 700, r = 70..192)
  // =========================================================================
  const hxFront = 576;
  const hxRear = 688;
  const rInnerAt = (x) => {
    const t = Math.max(0, Math.min(1, (x - hxFront) / (hxRear - hxFront)));
    return 134.0 + (73.0 - 134.0) * t; // Clears compressor cone (>8.5 mm clearance everywhere)
  };
  const rOuter = 193.2;

  const innerShroudProfile = [
    [hxFront, rInnerAt(hxFront) + 1.4],
    [hxRear, rInnerAt(hxRear) + 1.4],
  ];
  const innerShroud = revolved(innerShroudProfile, 1.4);
  const outerShroudRaw = revolved([[hxFront, rOuter], [hxRear, rOuter]], 1.5);

  // Build 3 concentric layers of 31F-style circumferential serpentine coil tubes
  // ("instant-noodle" wavy serpentine heat-exchange matrix inside the annular passage)
  const coilTubes = [];
  const layerFractions = [0.23, 0.50, 0.77];
  const coilTubeRadius = 2.05;

  for (let li = 0; li < layerFractions.length; li++) {
    const frac = layerFractions[li];
    // Two axial serpentine bands per radial layer (front pass & rear pass)
    for (let pass = 0; pass < 2; pass++) {
      const xCenterBase = pass === 0 ? 604 : 658;
      const xAmp = 16.5;
      const waves = 18; // 18 full serpentine axial waves around 360 deg
      const samples = 216;
      const phase = (li * 40 + pass * 10) * (Math.PI / 180);
      const pts = [];
      for (let s = 0; s <= samples; s++) {
        const thetaDeg = (360 * s) / samples;
        const thetaRad = (thetaDeg * Math.PI) / 180;
        const x = xCenterBase + xAmp * Math.sin(waves * thetaRad + phase);
        const rIn = rInnerAt(x) + 5.5;
        const rOut = rOuter - 6.0;
        const r = rIn + (rOut - rIn) * frac;
        pts.push(polar(x, r, thetaDeg));
      }
      // Build closed ring tube cleanly
      const pieces = [];
      for (let i = 1; i < pts.length; i++) {
        pieces.push(cylinder(pts[i - 1], pts[i], coilTubeRadius, coilTubeRadius, 14));
      }
      for (let i = 0; i < pts.length - 1; i++) {
        pieces.push(M.sphere(coilTubeRadius, 12).translate(pts[i]));
      }
      const ringSolid = union(pieces);
      pieces.forEach(p => p.delete());
      coilTubes.push(ringSolid);
    }
  }
  const serpentineMatrix = union(coilTubes);
  coilTubes.forEach(c => c.delete());

  // 6 slim radial support combs anchoring inner shroud to outer shroud between coil passes (x = 631)
  const combX = 631;
  const combSpokes = [15, 75, 135, 195, 255, 315].map(ang =>
    sector(combX - 2.2, combX + 2.2, rInnerAt(combX) + 1.0, rOuter - 1.1, ang - 1.4, ang + 1.4)
  );
  const combRaw = union(combSpokes);
  combSpokes.forEach(s => s.delete());

  // External Hot-Air Inlet Distribution Ring (x = 681) & Spent-Air Exhaust Ring (x = 583)
  function torusRing(xCenter, majorR, tubeR, segMajor = 96) {
    const pts = Array.from({ length: segMajor + 1 }, (_, i) => polar(xCenter, majorR, (360 * i) / segMajor));
    const segs = [];
    for (let i = 1; i < pts.length; i++) segs.push(cylinder(pts[i - 1], pts[i], tubeR, tubeR, 20));
    for (let i = 0; i < segMajor; i++) segs.push(M.sphere(tubeR, 16).translate(pts[i]));
    const res = union(segs);
    segs.forEach(s => s.delete());
    return res;
  }

  const manifoldR = 198.2;
  const hotRingX = 681;
  const coldRingX = 583;
  const hotRingOuter = torusRing(hotRingX, manifoldR, 4.0, 96);
  const hotRingBore = torusRing(hotRingX, manifoldR, 2.7, 96);
  const coldRingOuter = torusRing(coldRingX, manifoldR, 3.8, 96);
  const coldRingBore = torusRing(coldRingX, manifoldR, 2.5, 96);

  // Radial header stubs connecting the outer distribution rings into the shroud wall (every 45 deg)
  const radialStubsOuter = [];
  const radialStubsBore = [];
  for (let k = 0; k < 8; k++) {
    const ang = 22.5 + k * 45;
    radialStubsOuter.push(cylinder(polar(hotRingX, rOuter - 0.8, ang), polar(hotRingX, manifoldR, ang), 2.8, 2.8, 20));
    radialStubsBore.push(cylinder(polar(hotRingX, rOuter - 2.0, ang), polar(hotRingX, manifoldR, ang), 1.8, 1.8, 20));
    radialStubsOuter.push(cylinder(polar(coldRingX, rOuter - 0.8, ang), polar(coldRingX, manifoldR, ang), 2.6, 2.6, 20));
    radialStubsBore.push(cylinder(polar(coldRingX, rOuter - 2.0, ang), polar(coldRingX, manifoldR, ang), 1.7, 1.7, 20));
  }

  // 4 Spent-air aft-angled exhaust nozzles on front manifold (discharging 19.9°C spent air to outer fan stream)
  for (const ang of [45, 145, 225, 315]) {
    const pStart = polar(coldRingX, manifoldR, ang);
    const pMid = polar(coldRingX - 8, manifoldR + 7, ang);
    const pEnd = polar(coldRingX + 10, manifoldR + 14, ang);
    const pathPts = roundPath([pStart, pMid, pEnd], 4);
    radialStubsOuter.push(tubePath(pathPts, 3.1));
    radialStubsBore.push(tubePath(pathPts, 2.0, 0.3));
  }

  const manifoldsOuter = union([hotRingOuter, coldRingOuter, ...radialStubsOuter]);
  const manifoldsBore = union([hotRingBore, coldRingBore, ...radialStubsBore]);

  // Assemble clean Stage 0 parts without mutual intersection
  const shroudCutters = union([manifoldsOuter, combRaw]);
  const outerShroud = outerShroudRaw.subtract(shroudCutters);
  const combFinal = combRaw.subtract(union([innerShroud, serpentineMatrix]));
  const manifoldsFinal = manifoldsOuter.subtract(union([manifoldsBore, outerShroudRaw]));

  add('stage0-31f-serpentine-coils', '第0级类31F多层蛇形螺旋换热盘管束', 'stage0Recuperator', '#c87a41', serpentineMatrix, coilFinish);
  add('stage0-hx-outer-shroud', '第0级环形空-空回热器外导流机匣', 'stage0Recuperator', '#93a6b1', outerShroud, shroudFinish);
  add('stage0-hx-inner-shroud', '第0级环形空-空回热器内锥导流套', 'stage0Recuperator', '#7c919e', innerShroud, shroudFinish);
  add('stage0-hx-comb-supports', '盘管束径向梳状支承肋', 'stage0Recuperator', '#a8b7c0', combFinal, shroudFinish);
  add('stage0-hx-manifolds', '第0级回热器进出集气环与放热尾气排口', 'stage0Recuperator', '#b58052', manifoldsFinal, coilFinish);

  // =========================================================================
  // 2. Twin Insulated Hot-Cooling-Air Return Ducts & Front Butterfly Valves V0
  //    Angles: 60° and 300° (clear of 0/120/240 rails, 120 coolant, 240 wiring)
  //    Taps interstage-guide-1 at x = 1016 (r = 157.5) -> r = 286 -> x = 681 -> r = 198.2
  // =========================================================================
  const returnAngles = [60, 300];
  const tapX = 1016;
  // guideRadius at x=1016 on Stage 1-2 guide (1000..1100, r0=163.2, r1=87.2):
  // t = 0.16, smooth(0.16) = 0.0688 => r_guide(1016) = 163.2 - 76 * 0.0688 = 157.97 mm
  const rGuideTap = 158.0;
  const rRun = 286.0;
  const valveX = 762;
  const pipeR = 5.4;
  const pipeBoreR = 3.9;

  const ductPipesOuter = [];
  const ductPipesBore = [];
  const ductSeats = []; // Cutters for Stage 2 fixed variable-intake duct (r ≈ 217 at x = 1016)
  const guideSeats = []; // Cutters for interstage-guide-1 at tapX
  const valveBodies = [];
  const valveDiscs = [];

  for (const [idx, ang] of returnAngles.entries()) {
    const pts = roundPath([
      polar(tapX, rGuideTap + 0.6, ang),
      polar(tapX, rRun, ang),
      polar(hotRingX, rRun, ang),
      polar(hotRingX, manifoldR + 2.2, ang),
    ], 14);

    ductPipesOuter.push(tubePath(pts, pipeR));
    ductPipesBore.push(tubePath(pts, pipeBoreR, 0.4));

    // Collar grommet where pipe crosses Stage 2 stationary intake duct (r = 215.8..217)
    const grommet = cylinder(polar(tapX, 211, ang), polar(tapX, 223, ang), pipeR + 2.0, pipeR + 2.0, 32);
    ductPipesOuter.push(grommet);
    ductSeats.push(cylinder(polar(tapX, 210, ang), polar(tapX, 224, ang), pipeR + 2.15, pipeR + 2.15, 32));

    // Flared collector boss seated against interstage-guide-1 outer wall
    const collectorBoss = cylinder(polar(tapX, rGuideTap - 0.5, ang), polar(tapX, rGuideTap + 6.5, ang), pipeR + 2.4, pipeR + 1.4, 32);
    ductPipesOuter.push(collectorBoss);
    guideSeats.push(cylinder(polar(tapX, rGuideTap - 3.0, ang), polar(tapX, rGuideTap + 7.0, ang), pipeR + 2.5, pipeR + 2.5, 32));

    // Butterfly Control Valve V0 at x = valveX, r = rRun
    const vLo = polar(valveX - 13, rRun, ang);
    const vHi = polar(valveX + 13, rRun, ang);
    const vFlange1 = cylinder(polar(valveX - 13, rRun, ang), polar(valveX - 9.5, rRun, ang), 9.6, 9.6, 36);
    const vFlange2 = cylinder(polar(valveX + 9.5, rRun, ang), polar(valveX + 13, rRun, ang), 9.6, 9.6, 36);
    const vBarrel = cylinder(polar(valveX - 9.5, rRun, ang), polar(valveX + 9.5, rRun, ang), 7.6, 7.6, 36);
    const vActuatorStem = cylinder(polar(valveX, rRun + 6.5, ang), polar(valveX, rRun + 15.5, ang), 3.4, 3.4, 24);
    const vActuatorHead = cylinder(polar(valveX, rRun + 15.5, ang), polar(valveX, rRun + 22.5, ang), 6.8, 6.8, 32);
    const vBore = cylinder(polar(valveX - 13.5, rRun, ang), polar(valveX + 13.5, rRun, ang), pipeBoreR, pipeBoreR, 32);

    const vBody = union([vFlange1, vFlange2, vBarrel, vActuatorStem, vActuatorHead]).subtract(vBore);
    valveBodies.push({ id: `front-recuperation-valve-v0-${idx + 1}`, ang, solid: vBody, envelope: cylinder(vLo, vHi, 9.8, 9.8, 36) });

    // Internal circular butterfly throttle disc (0.35 mm radial running clearance inside valve bore)
    const discRadius = pipeBoreR - 0.35;
    const disc = cylinder([-0.55, 0, 0], [0.55, 0, 0], discRadius, discRadius, 32)
      .rotate([0, 18, 0])
      .translate(polar(valveX, rRun, ang));
    valveDiscs.push({ id: `front-valve-v0-disc-${idx + 1}`, solid: disc });
  }

  const allValveEnvelopes = union(valveBodies.map(v => v.envelope));
  const allDuctBores = union(ductPipesBore);
  const returnPipesFinal = union(ductPipesOuter)
    .subtract(union([allDuctBores, allValveEnvelopes, manifoldsOuter, manifoldsBore]));

  add('hot-cooling-return-ducts', '第1级热冷却尾气回热采集母管（双路保温）', 'recuperationPiping', '#d97236', returnPipesFinal, pipeFinish);

  for (const [idx, v] of valveBodies.entries()) {
    add(v.id, `前端回热调节蝶阀 V0-${idx + 1}（地面关 / 高空开）`, 'recuperationValves', '#c7a152', v.solid,
      { ...valveFinish, valveRole: 'V0', valveIndex: idx + 1 });
  }
  for (const [idx, d] of valveDiscs.entries()) {
    add(d.id, `前端回热蝶阀阀板 V0-${idx + 1}`, 'recuperationValves', '#e2e8ec', d.solid,
      { ...valveFinish, valveRole: 'V0-disc', valveIndex: idx + 1 });
  }

  // =========================================================================
  // 3. Closed-Cathode Reaction-Air 31F Helical Conditioner & 3-Way Valve Vr
  //    Wraps central blue airMain (r_outer = 18.0 mm) at x = 772 .. 868
  //    Clear of airMain (18.0 mm) and returnMain (r = 26..34 mm at 225°)
  // =========================================================================
  const rxFront = 772;
  const rxRear = 868;
  const rxTurns = 11;
  const rxSamples = 176;
  const rxHelixPts = Array.from({ length: rxSamples + 1 }, (_, i) => {
    const t = i / rxSamples;
    return polar(rxFront + (rxRear - rxFront) * t, 20.35, 360 * rxTurns * t);
  });
  const rxCoilPieces = [];
  for (let i = 1; i < rxHelixPts.length; i++) {
    rxCoilPieces.push(cylinder(rxHelixPts[i - 1], rxHelixPts[i], 1.25, 1.25, 14));
  }
  for (let i = 0; i < rxHelixPts.length; i++) {
    rxCoilPieces.push(M.sphere(1.25, 12).translate(rxHelixPts[i]));
  }
  const rxCoilSolid = union(rxCoilPieces);
  rxCoilPieces.forEach(p => p.delete());

  // Outer micro-recuperator jacket (r = 22.1 .. 24.4 mm, leaving >1.6 mm gap to returnMain at r=26 mm!)
  const rxJacketRaw = revolved([[rxFront - 4.5, 24.4], [rxRear + 4.5, 24.4]], 2.3);
  const rxEndCaps = union([
    revolved([[rxFront - 4.5, 24.4], [rxFront - 1.6, 24.4]], 6.0),
    revolved([[rxRear + 1.6, 24.4], [rxRear + 4.5, 24.4]], 6.0),
  ]).subtract(cylinder([rxFront - 6, 0, 0], [rxRear + 6, 0, 0], 18.25, 18.25, 96));

  // Cut 4 inspection/flow slots in jacket so internal copper coil is visible even without cutaway
  const windowCuts = [35, 125, 215, 305].map(ang =>
    sector(rxFront + 8, rxRear - 8, 21.8, 25.0, ang - 18, ang + 18)
  );
  const rxJacket = union([rxJacketRaw, rxEndCaps]).subtract(union(windowCuts));

  // 3-Way Rotary Thermal Control Valve Vr at angle = 55° (opposite returnMain 225°), x = 788, r = 24.5..39.5
  const vrAngle = 55;
  const vrX = 790;
  const vrNeck = cylinder(polar(vrX, 24.1, vrAngle), polar(vrX, 30.0, vrAngle), 4.2, 4.2, 28);
  const vrBody = cylinder(polar(vrX - 9, 33.5, vrAngle), polar(vrX + 9, 33.5, vrAngle), 6.2, 6.2, 36);
  const vrHotPort = cylinder(polar(vrX + 5, 33.5, vrAngle), polar(vrX + 15, 38.0, vrAngle + 14), 3.0, 3.0, 24);
  const vrCoolPort = cylinder(polar(vrX - 5, 33.5, vrAngle), polar(vrX - 15, 38.0, vrAngle - 14), 3.0, 3.0, 24);
  const vrActuator = cylinder(polar(vrX, 39.2, vrAngle), polar(vrX, 44.5, vrAngle), 4.5, 4.5, 28);
  const vrBore = cylinder(polar(vrX, 23.0, vrAngle), polar(vrX, 35.0, vrAngle), 2.5, 2.5, 24);

  const vrSolid = union([vrNeck, vrBody, vrHotPort, vrCoolPort, vrActuator])
    .subtract(union([vrBore, rxJacket, rxCoilSolid]));

  add('reaction-31f-helical-coil', '闭式反应气环形螺旋盘管双向调温芯体', 'reactionRecuperator', '#d27d46', rxCoilSolid, coilFinish);
  add('reaction-hx-jacket', '闭式反应气回热/微中冷换热套筒', 'reactionRecuperator', '#6f8b99', rxJacket, shroudFinish);
  add('reaction-3way-valve-vr', '闭式反应气调温三通阀 Vr（回热/微中冷锁温55°C）', 'recuperationValves', '#cfa550', vrSolid,
    { ...valveFinish, valveRole: 'Vr' });

  return {
    ductSeats: union(ductSeats),
    guideSeats: union(guideSeats),
    verification: {
      scheme: 'A2-31F-annular-serpentine-recuperator',
      stage0AxialRangeMm: [hxFront, hxRear],
      stage0OuterRadiusMm: rOuter,
      returnDuctAnglesDeg: returnAngles,
      returnDuctRadiusMm: rRun,
      reactionConditionerAxialRangeMm: [rxFront, rxRear],
      valves: ['V0-1', 'V0-2', 'Vr', 'Vs1', 'Vs2', 'Vs3'],
    },
  };
}
