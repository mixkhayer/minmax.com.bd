export type RackFamilyOption =
  | 'selective-pallet'
  | 'double-deep-pallet'
  | 'drive-in-pallet'
  | 'longspan-shelving'
  | 'mezzanine-platform';

export type ForkliftType = 'counterbalance' | 'reach-truck' | 'vna-turret' | 'manual-pallet-jack';

export interface RackConfiguratorInput {
  family: RackFamilyOption;
  bays: number;
  levels: number;
  bayWidthMm: number;
  depthMm: number;
  uprightHeightMm: number;
  loadPerLevelKg: number;
}

export interface RackConfiguratorOutput {
  family: RackFamilyOption;
  bays: number;
  levels: number;
  totalShelfLevels: number;
  totalHeightMm: number;
  totalLengthMm: number;
  totalLoadCapacityKg: number;
  estimatedPalletPositions: number;
  bom: {
    uprightFrames: number;
    pairOfBeams: number;
    safetyLockPins: number;
    anchorBolts: number;
    rowSpacers: number;
    deckingPanels: number;
  };
  estimatedSteelWeightKg: number;
  estimatedPriceMinBdt: number;
  estimatedPriceMaxBdt: number;
  recommendedSteelSpec: string;
  assumptions: string[];
}

export function calculateRackConfiguration(input: RackConfiguratorInput): RackConfiguratorOutput {
  const bays = Math.max(1, Math.min(50, Math.round(input.bays)));
  const levels = Math.max(2, Math.min(8, Math.round(input.levels)));
  const bayWidthMm = Math.max(1200, Math.min(3600, Math.round(input.bayWidthMm)));
  const depthMm = Math.max(450, Math.min(1500, Math.round(input.depthMm)));
  const uprightHeightMm = Math.max(2000, Math.min(12000, Math.round(input.uprightHeightMm)));
  const loadPerLevelKg = Math.max(150, Math.min(4500, Math.round(input.loadPerLevelKg)));

  const uprightFrames = bays + 1;
  const pairOfBeams = bays * levels;
  const safetyLockPins = pairOfBeams * 4;
  const anchorBolts = uprightFrames * 4;
  const rowSpacers = Math.max(0, Math.floor(uprightFrames * 2));
  const deckingPanels =
    input.family === 'longspan-shelving' || input.family === 'mezzanine-platform' ? bays * levels * 3 : 0;

  // Indicative steel tonnage model (clearly marked as engineering estimate)
  const heightMeters = uprightHeightMm / 1000;
  const beamMeters = bayWidthMm / 1000;
  const loadFactor = loadPerLevelKg > 2500 ? 1.28 : loadPerLevelKg > 1500 ? 1.12 : 0.85;
  const familyMultiplier =
    input.family === 'mezzanine-platform'
      ? 1.45
      : input.family === 'drive-in-pallet'
      ? 1.22
      : input.family === 'double-deep-pallet'
      ? 1.1
      : input.family === 'longspan-shelving'
      ? 0.65
      : 1.0;

  const steelPerFrameKg = heightMeters * 14.5 * loadFactor * familyMultiplier;
  const steelPerBeamPairKg = beamMeters * 9.8 * loadFactor * familyMultiplier;
  const deckSteelKg = deckingPanels * 7.5;

  const estimatedSteelWeightKg = Math.round(
    uprightFrames * steelPerFrameKg + pairOfBeams * steelPerBeamPairKg + deckSteelKg
  );

  // Indicative BDT per kg fabricated & powder-coated range (Placeholder pricing band for customer guidance)
  const baseCostPerKg = input.family === 'longspan-shelving' ? 215 : 235;
  const rawTotal = estimatedSteelWeightKg * baseCostPerKg;
  const estimatedPriceMinBdt = Math.round((rawTotal * 0.92) / 500) * 500;
  const estimatedPriceMaxBdt = Math.round((rawTotal * 1.12) / 500) * 500;

  const palletsPerBayLevel = input.family === 'longspan-shelving' ? 0 : bayWidthMm >= 2500 ? 2 : 1;
  const estimatedPalletPositions =
    palletsPerBayLevel * bays * levels * (input.family === 'double-deep-pallet' ? 2 : 1);

  const recommendedSteelSpec =
    loadPerLevelKg >= 2500
      ? '90×70mm Upright (2.0–2.5mm CRCA) · 120×50mm Box Beam (Placeholder – verify with Engineer)'
      : loadPerLevelKg >= 1000
      ? '80×60mm Upright (1.8–2.0mm CRCA) · 100×50mm Box Beam (Placeholder – verify with Engineer)'
      : '55×45mm Upright (1.5mm CRCA) · Step Beam / GI Deck (Placeholder – verify with Engineer)';

  return {
    family: input.family,
    bays,
    levels,
    totalShelfLevels: bays * levels,
    totalHeightMm: uprightHeightMm,
    totalLengthMm: bays * bayWidthMm + uprightFrames * 90,
    totalLoadCapacityKg: bays * levels * loadPerLevelKg,
    estimatedPalletPositions,
    bom: {
      uprightFrames,
      pairOfBeams,
      safetyLockPins,
      anchorBolts,
      rowSpacers,
      deckingPanels,
    },
    estimatedSteelWeightKg,
    estimatedPriceMinBdt,
    estimatedPriceMaxBdt,
    recommendedSteelSpec,
    assumptions: [
      'Preliminary sizing estimate only; final gauge & seismic bracing require Gazipur Engineering review.',
      'Price band includes CRCA steel, pre-treatment, epoxy-polyester powder coating, and standard anchors.',
      'Site survey required to validate concrete slab thickness & floor flatness.',
    ],
  };
}

export interface WarehouseLayoutInput {
  lengthM: number;
  widthM: number;
  clearHeightM: number;
  palletLengthMm: number;
  palletWidthMm: number;
  palletHeightMm: number;
  palletWeightKg: number;
  forklift: ForkliftType;
  warehouseRentPerSqftBdt: number;
}

export interface WarehouseLayoutOutput {
  floorAreaSqm: number;
  floorAreaSqft: number;
  recommendedAisleWidthMm: number;
  verticalLevels: number;
  estimatedRackRows: number;
  baysPerRow: number;
  proposedPalletPositions: number;
  baselineFloorStackPositions: number;
  extraPalletPositions: number;
  capacityGainPercent: number;
  estimatedStorageWeightTons: number;
  indicativeInvestmentBdt: number;
  monthlySpaceSavingsBdt: number;
  estimatedPaybackMonths: number;
  assumptions: string[];
}

export function calculateWarehouseLayoutAndRoi(input: WarehouseLayoutInput): WarehouseLayoutOutput {
  const lengthM = Math.max(8, Math.min(250, input.lengthM));
  const widthM = Math.max(6, Math.min(180, input.widthM));
  const clearHeightM = Math.max(3.5, Math.min(18, input.clearHeightM));
  const palletLengthMm = Math.max(800, Math.min(1500, input.palletLengthMm));
  const palletWidthMm = Math.max(800, Math.min(1500, input.palletWidthMm));
  const palletHeightMm = Math.max(900, Math.min(2400, input.palletHeightMm));
  const palletWeightKg = Math.max(200, Math.min(2500, input.palletWeightKg));
  const rentPerSqft = Math.max(10, Math.min(500, input.warehouseRentPerSqftBdt));

  const aisleMap: Record<ForkliftType, number> = {
    'counterbalance': 3800,
    'reach-truck': 2850,
    'vna-turret': 1850,
    'manual-pallet-jack': 2200,
  };

  const maxHeightByForkliftM: Record<ForkliftType, number> = {
    'counterbalance': 7.5,
    'reach-truck': 11.5,
    'vna-turret': 15.0,
    'manual-pallet-jack': 3.2,
  };

  const recommendedAisleWidthMm = aisleMap[input.forklift];
  const usableHeightMm = Math.min(clearHeightM, maxHeightByForkliftM[input.forklift]) * 1000 - 450;
  const levelHeightMm = palletHeightMm + 250;
  const verticalLevels = Math.max(2, Math.floor(usableHeightMm / levelHeightMm));

  // Subtract 4.0m main staging/dock margin along length
  const usableLengthMm = Math.max(3000, lengthM * 1000 - 4000);
  const baySpanMm = palletWidthMm * 2 + 300;
  const baysPerRow = Math.max(1, Math.floor(usableLengthMm / baySpanMm));

  // Usable width across back-to-back rack pairs + aisle
  const usableWidthMm = Math.max(3000, widthM * 1000 - 1600);
  const rackDepthMm = palletLengthMm + 120;
  const modulePairMm = rackDepthMm * 2 + recommendedAisleWidthMm;
  const rackPairs = Math.max(1, Math.floor(usableWidthMm / modulePairMm));
  const estimatedRackRows = rackPairs * 2;

  const proposedPalletPositions = estimatedRackRows * baysPerRow * verticalLevels * 2;
  const baselineFloorStackPositions = Math.max(
    1,
    Math.floor((lengthM * widthM * 0.55) / ((palletLengthMm / 1000) * (palletWidthMm / 1000)))
  );
  const extraPalletPositions = Math.max(0, proposedPalletPositions - baselineFloorStackPositions);
  const capacityGainPercent = Math.round((extraPalletPositions / baselineFloorStackPositions) * 100);

  const floorAreaSqm = Math.round(lengthM * widthM);
  const floorAreaSqft = Math.round(floorAreaSqm * 10.7639);
  const estimatedStorageWeightTons = Math.round((proposedPalletPositions * palletWeightKg) / 1000);

  // Indicative ROI assumptions (editable and transparently shown)
  const indicativeCostPerPositionBdt = 9200; // Placeholder engineering benchmark
  const indicativeInvestmentBdt = proposedPalletPositions * indicativeCostPerPositionBdt;
  const sqftSavedEquivalent = Math.round(
    (extraPalletPositions * ((palletLengthMm / 1000) * (palletWidthMm / 1000)) * 1.35) * 10.7639
  );
  const monthlySpaceSavingsBdt = Math.max(15000, sqftSavedEquivalent * rentPerSqft);
  const estimatedPaybackMonths = Math.max(3, Math.round(indicativeInvestmentBdt / monthlySpaceSavingsBdt));

  return {
    floorAreaSqm,
    floorAreaSqft,
    recommendedAisleWidthMm,
    verticalLevels,
    estimatedRackRows,
    baysPerRow,
    proposedPalletPositions,
    baselineFloorStackPositions,
    extraPalletPositions,
    capacityGainPercent,
    estimatedStorageWeightTons,
    indicativeInvestmentBdt,
    monthlySpaceSavingsBdt,
    estimatedPaybackMonths,
    assumptions: [
      `Staging & fire aisle allowance: 4.0m length clearance, ${recommendedAisleWidthMm}mm working aisle.`,
      `Benchmark investment assumption: ৳${indicativeCostPerPositionBdt.toLocaleString('en-US')}/pallet position (Placeholder – verify via formal quote).`,
      `Monthly savings estimated from equivalent floor area avoided at ৳${rentPerSqft}/sqft rent.`,
    ],
  };
}
