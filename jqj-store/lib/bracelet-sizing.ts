export type MeasurementUnit = "cm" | "in";
export type BraceletFit = "close" | "everyday" | "relaxed";

const allowances: Record<MeasurementUnit, Record<BraceletFit, number>> = {
  cm: { close: 0, everyday: 1.25, relaxed: 2.5 },
  in: { close: 0, everyday: 0.5, relaxed: 1 },
};

export function braceletMeasurement(
  measurement: string,
  unit: MeasurementUnit,
  fit: BraceletFit,
): { ok: true; length: number } | { ok: false; error: string } {
  const wrist = Number(measurement);
  if (!measurement.trim() || !Number.isFinite(wrist) || wrist <= 0) {
    return { ok: false, error: "Enter a wrist measurement greater than zero." };
  }
  return { ok: true, length: wrist + allowances[unit][fit] };
}
