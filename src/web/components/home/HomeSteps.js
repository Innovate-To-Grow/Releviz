import { LinkIcon } from "@/components/ui/icons";

const STEPS = [
  {
    title: "Suggest the options",
    copy: "Pick the dates, time range, location, and response deadline.",
  },
  {
    title: "Share one link",
    copy: "Invite your group with a secure link or event code—no spreadsheet required.",
  },
  {
    title: "Choose the best time",
    copy: "Compare everyone's availability and finalize the strongest overlap.",
  },
];

export function HomeSteps() {
  return (
    <section className="mt-5 home-steps" aria-labelledby="steps-heading">
      <span className="eyebrow">One shared view, one clear answer</span>
      <h2 id="steps-heading" className="mb-3">
        How Releviz works
      </h2>
      <ol className="row g-3 list-unstyled mb-3" role="list">
        {STEPS.map((step, index) => (
          <li key={step.title} className="col-md-4 d-flex">
            <div className="card w-100">
              <div className="card-body">
                <span className="section-index mb-3">{index + 1}</span>
                <h3 className="h5">{step.title}</h3>
                <p className="text-secondary mb-0">{step.copy}</p>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <p className="d-flex align-items-center gap-2 text-secondary small mb-0 home-trust-note">
        <span className="icon-inline" aria-hidden="true">
          <LinkIcon />
        </span>
        <span>
          Each poll keeps its own shareable code, participants, and live result.
        </span>
      </p>
    </section>
  );
}
