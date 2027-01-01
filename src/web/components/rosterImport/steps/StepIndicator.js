const STEPS = ["Source", "Columns", "Review", "Done"];

const PHASE_STEP = { source: 1, mapping: 2, preview: 3, complete: 4 };

export function StepIndicator({ phase }) {
  const current = PHASE_STEP[phase] || 1;
  return (
    <ol className="step-indicator" aria-label="Import steps">
      {STEPS.map((label, index) => {
        const step = index + 1;
        const modifier =
          step < current
            ? " step-indicator__item--done"
            : step === current
              ? " step-indicator__item--active"
              : "";
        return (
          <li
            key={label}
            className={`step-indicator__item${modifier}`}
            aria-current={step === current ? "step" : undefined}
          >
            {label}
          </li>
        );
      })}
    </ol>
  );
}
