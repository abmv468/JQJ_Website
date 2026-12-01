"use client";

import { useEffect, useState } from "react";
import {
  braceletMeasurement,
  type BraceletFit,
  type MeasurementUnit,
} from "@/lib/bracelet-sizing";

export default function SizeCalculator() {
  const [measurement, setMeasurement] = useState("");
  const [unit, setUnit] = useState<MeasurementUnit>("cm");
  const [fit, setFit] = useState<BraceletFit>("everyday");
  const [submitted, setSubmitted] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const result = braceletMeasurement(measurement, unit, fit);

  return (
    <section className="support-panel" aria-labelledby="fit-calculator-title">
      <h2 id="fit-calculator-title">Find your preferred fit</h2>
      <noscript>
        <p>
          The calculator requires JavaScript. Use the measurement and fit
          instructions below instead.
        </p>
      </noscript>
      <p className="mb-5">
        Use your wrist circumference, not the length of an existing bracelet.
      </p>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(true);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="support-field" htmlFor="wrist-measurement">
            Wrist measurement
            <input
              id="wrist-measurement"
              disabled={!hydrated}
              type="number"
              inputMode="decimal"
              step="any"
              value={measurement}
              onChange={(event) => setMeasurement(event.target.value)}
              aria-invalid={submitted && !result.ok}
              aria-describedby={
                submitted && !result.ok ? "measurement-error" : "fit-note"
              }
            />
          </label>
          <label className="support-field" htmlFor="measurement-unit">
            Unit
            <select
              id="measurement-unit"
              disabled={!hydrated}
              value={unit}
              onChange={(event) => {
                const nextUnit = event.target.value === "in" ? "in" : "cm";
                if (
                  measurement.trim() &&
                  Number.isFinite(Number(measurement)) &&
                  nextUnit !== unit
                ) {
                  setMeasurement(
                    String(
                      Number(
                        (
                          Number(measurement) *
                          (nextUnit === "in" ? 1 / 2.54 : 2.54)
                        ).toFixed(4),
                      ),
                    ),
                  );
                }
                setUnit(nextUnit);
              }}
            >
              <option value="cm">Centimetres (cm)</option>
              <option value="in">Inches (in)</option>
            </select>
          </label>
          <label className="support-field" htmlFor="bracelet-fit">
            Preferred fit
            <select
              id="bracelet-fit"
              disabled={!hydrated}
              value={fit}
              onChange={(event) => {
                const value = event.target.value;
                if (
                  value === "close" ||
                  value === "everyday" ||
                  value === "relaxed"
                )
                  setFit(value);
              }}
            >
              <option value="close">Close</option>
              <option value="everyday">Everyday</option>
              <option value="relaxed">Relaxed</option>
            </select>
          </label>
        </div>
        <button
          type="submit"
          disabled={!hydrated}
          className="support-button mt-5"
        >
          Calculate fit
        </button>
        <div aria-live="polite">
          {submitted &&
            (result.ok ? (
              <output className="support-result">
                Approximate preferred length:{" "}
                <strong>
                  {result.length.toFixed(2)} {unit}
                </strong>
              </output>
            ) : (
              <p id="measurement-error" className="support-error mt-4">
                {result.error}
              </p>
            ))}
        </div>
      </form>
      <p id="fit-note" className="mt-4 text-sm">
        This is a fit guide, not a product size selection. Bead size, shape, and
        clasp can affect fit. Compare the product specifications and confirm
        with us before ordering if you are unsure.
      </p>
    </section>
  );
}
