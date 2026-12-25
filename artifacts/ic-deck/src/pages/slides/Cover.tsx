const base = import.meta.env.BASE_URL;

export default function Cover() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-bg font-body text-text">
      <div className="absolute left-[2vw] top-[3.6vh] h-[92.8vh] w-[96vw] border-[0.25vw] border-ink" />
      <div className="absolute left-[2.8vw] top-[5vh] h-[90vh] w-[94.4vw] border border-gold" />

      <div className="absolute left-[62vw] top-[5vh] h-[90vh] w-[35.2vw] bg-ink" />
      <img
        src={`${base}rosette.png`}
        crossOrigin="anonymous"
        alt="Engraved guilloche rosette"
        className="absolute left-[64.1vw] top-[18.9vh] h-[31vw] w-[31vw]"
      />
      <div className="absolute left-[72.6vw] top-[42vh] w-[14vw] text-center">
        <p className="deck-figure text-[3vw] text-vellum">ACQ/3.0</p>
        <p className="mt-[1.4vh] font-serif text-[1.7vw] italic leading-[1.2] text-vellum">Underwriting</p>
      </div>
      <p className="absolute left-[62vw] top-[84vh] w-[35.2vw] text-center font-mono text-[1.6vw] text-vellum">
        Ref. ACQ3-DEAL-V
      </p>

      <p className="absolute left-[6vw] top-[12vh] w-[52vw] font-serif text-[2.6vw] italic leading-[1.2]">
        Presented to the Investment Committee
      </p>
      <h1 className="deck-title absolute left-[6vw] top-[23vh] w-[53vw] text-[6.6vw] !leading-[0.98]">
        <span className="block whitespace-nowrap">The Veranda</span>
        <span className="block whitespace-nowrap">at North</span>
        <span className="block whitespace-nowrap">Hills</span>
      </h1>
      <p className="absolute left-[6vw] top-[61vh] w-[50vw] text-[2.1vw] leading-[1.4]">
        168-unit value-add multifamily, 4120 Six Forks Rd, Raleigh-Durham, NC
      </p>

      <div className="absolute left-[6vw] top-[76vh] flex w-[52vw] border-t-2 border-ink pt-[2vh] text-[1.6vw] leading-[1.35]">
        <div className="w-[20vw]">
          <p className="text-muted">Sponsor</p>
          <p className="mt-[0.6vh] font-medium">Meridian Residential Partners</p>
        </div>
        <div className="w-[17vw] pl-[2vw]">
          <p className="text-muted">Broker</p>
          <p className="mt-[0.6vh] font-medium">CBRE Multifamily Carolinas</p>
        </div>
        <div className="w-[15vw] pl-[2vw]">
          <p className="text-muted">Date</p>
          <p className="mt-[0.6vh] font-medium">December 25, 2026</p>
        </div>
      </div>
    </div>
  );
}
