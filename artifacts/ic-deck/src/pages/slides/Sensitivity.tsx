export default function Sensitivity() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-bg font-body text-text">
      <div className="absolute left-0 top-0 flex h-[14vh] w-[100vw] items-center border-b-[0.5vh] border-gold bg-ink px-[6vw]">
        <h1 className="deck-title text-[3.6vw] text-vellum">Sensitivity matrix</h1>
      </div>

      <p className="absolute left-[6vw] top-[17.5vh] w-[88vw] font-serif text-[2.3vw] leading-[1.25]">
        At base rent growth, a 50 bps wider exit cap takes levered IRR to 13.9%.
      </p>

      <div className="absolute left-[6vw] top-[27vh] w-[60vw]">
        <p className="pl-[11vw] text-[1.7vw] font-semibold leading-[1.3]">Annual rent growth</p>
        <table className="mt-[1vh] w-[60vw] table-fixed border-collapse text-center font-mono text-[2.1vw]">
          <colgroup>
            <col className="w-[11vw]" />
            <col className="w-[9.8vw]" />
            <col className="w-[9.8vw]" />
            <col className="w-[9.8vw]" />
            <col className="w-[9.8vw]" />
            <col className="w-[9.8vw]" />
          </colgroup>
          <thead>
            <tr className="h-[7vh] border-b-2 border-ink text-[1.8vw]">
              <th className="text-left font-body text-[1.7vw] font-semibold">Exit cap</th>
              <th className="font-medium">1.75%</th>
              <th className="font-medium">2.50%</th>
              <th className="font-medium">3.25%</th>
              <th className="font-medium">4.00%</th>
              <th className="font-medium">4.75%</th>
            </tr>
          </thead>
          <tbody>
            <tr className="h-[10vh]">
              <th className="text-left text-[1.8vw] font-medium">4.85%</th>
              <td className="border border-line bg-card">17.9%</td>
              <td className="border border-line bg-card">19.8%</td>
              <td className="border border-line bg-card">21.5%</td>
              <td className="border border-line bg-card">23.2%</td>
              <td className="border border-line bg-card">24.9%</td>
            </tr>
            <tr className="h-[10vh]">
              <th className="text-left text-[1.8vw] font-medium">5.10%</th>
              <td className="border border-line bg-card">15.9%</td>
              <td className="border border-line bg-card">17.7%</td>
              <td className="border border-line bg-card">19.5%</td>
              <td className="border border-line bg-card">21.3%</td>
              <td className="border border-line bg-card">22.9%</td>
            </tr>
            <tr className="h-[10vh]">
              <th className="text-left text-[1.8vw] font-medium">5.35%</th>
              <td className="border border-line bg-signal text-vellum">13.9%</td>
              <td className="border border-line bg-card">15.8%</td>
              <td className="border border-ink bg-ink text-[2.5vw] font-semibold text-gold">17.6%</td>
              <td className="border border-line bg-card">19.4%</td>
              <td className="border border-line bg-card">21.1%</td>
            </tr>
            <tr className="h-[10vh]">
              <th className="text-left text-[1.8vw] font-medium">5.60%</th>
              <td className="border border-line bg-signal text-vellum">11.9%</td>
              <td className="border border-line bg-signal text-vellum">13.9%</td>
              <td className="border border-line bg-card">15.8%</td>
              <td className="border border-line bg-card">17.6%</td>
              <td className="border border-line bg-card">19.3%</td>
            </tr>
            <tr className="h-[10vh]">
              <th className="text-left text-[1.8vw] font-medium">5.85%</th>
              <td className="border border-line bg-signal text-vellum">10.0%</td>
              <td className="border border-line bg-signal text-vellum">12.0%</td>
              <td className="border border-line bg-signal text-vellum">13.9%</td>
              <td className="border border-line bg-card">15.8%</td>
              <td className="border border-line bg-card">17.6%</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="absolute left-[70vw] top-[27vh] w-[24vw]">
        <p className="deck-figure whitespace-nowrap text-[6vw] text-signal">6 of 25</p>
        <p className="mt-[1.6vh] text-[2vw] leading-[1.35]">
          cases miss the 15.5% minimum levered IRR
        </p>
        <div className="mt-[4.4vh] border-t border-ink pt-[2.4vh]">
          <p className="text-[2vw] leading-[1.35]">
            The 125 bps yield spread needs an exit cap of 5.10% or lower.
          </p>
        </div>
        <div className="mt-[4.4vh] flex flex-col gap-[1.2vh] border-t border-ink pt-[2.4vh] text-[1.6vw] leading-[1.3]">
          <div className="flex items-center gap-[1vw]">
            <div className="h-[2.8vh] w-[2.4vw] bg-ink" />
            <p>Base case</p>
          </div>
          <div className="flex items-center gap-[1vw]">
            <div className="h-[2.8vh] w-[2.4vw] bg-signal" />
            <p>Below 15.5% IRR</p>
          </div>
        </div>
      </div>
    </div>
  );
}
