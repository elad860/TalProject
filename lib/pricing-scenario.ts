import { employerGrossHourlyFromNet } from "@/lib/employer-hourly-from-net";
import { parseNonNegativeFloat } from "@/lib/numeric-input";
import type { ScenarioStrings } from "@/lib/dashboard-state";

export type ScenarioNumbers = {
  operatingHours: number;
  volumeHoursFromMatching: number;
  totalHours: number;
  avgMonthlyTx: number;
  employerHr: number;
  multPct: number;
  directCost: number;
  grossCost: number;
  priceToClient: number;
  pocket: number;
  profitPctOnGross: number;
};

export function computeScenario(s: ScenarioStrings, matchingQtyPerHour: string): ScenarioNumbers {
  const operatingHours = parseNonNegativeFloat(s.netOpsHours);
  const avgMonthlyTx = parseNonNegativeFloat(s.avgMonthlyTx);
  const matchPerHr = parseNonNegativeFloat(matchingQtyPerHour);
  const employerNetHr = parseNonNegativeFloat(s.employerHourly);
  const employerHr = employerGrossHourlyFromNet(employerNetHr);
  const multPct = parseNonNegativeFloat(s.pricingMultiplierPct);

  const volumeHoursFromMatching = matchPerHr > 0 ? avgMonthlyTx / matchPerHr : 0;
  const totalHours = operatingHours + volumeHoursFromMatching;

  const directCost = matchPerHr > 0 ? (avgMonthlyTx / matchPerHr) * employerHr : 0;
  const grossCost = employerHr * operatingHours + directCost;
  const priceToClient = (grossCost * multPct) / 100;
  const pocket = priceToClient - grossCost;
  const profitPctOnGross = grossCost > 0 ? (pocket / grossCost) * 100 : 0;

  return {
    operatingHours,
    volumeHoursFromMatching,
    totalHours,
    avgMonthlyTx,
    employerHr,
    multPct,
    directCost,
    grossCost,
    priceToClient,
    pocket,
    profitPctOnGross,
  };
}
