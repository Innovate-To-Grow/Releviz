import BrandLogo from "@/components/layout/BrandLogo";

export function PanelHeader({ title, subtitle }) {
  return (
    <>
      <BrandLogo
        alt="Releviz"
        className="brand-logo brand-logo--auth mx-auto"
        priority
      />
      <div className="text-center">
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
    </>
  );
}
