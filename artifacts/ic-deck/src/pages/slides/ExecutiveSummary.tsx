export default function ExecutiveSummary() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-bg font-body text-text">
      <div className="absolute left-0 top-0 flex h-[14vh] w-[100vw] items-center border-b-[0.5vh] border-gold bg-ink px-[6vw]">
        <h1 className="deck-title text-[3.6vw] text-vellum">Executive summary</h1>
      </div>

      <p className="absolute left-[6vw] top-[17.5vh] w-[88vw] font-serif text-[2.3vw] leading-[1.25]">
        Returns clear the hurdle at the ask, but the ask is above our offer ceiling.
      </p>

      <div className="absolute left-[6vw] top-[27vh] w-[27vw]">
        <p className="deck-figure text-[9vw]">17.6%</p>
        <p className="mt-[1.4vh] text-[1.7vw] leading-[1.3]">Levered IRR at the $28.5M ask</p>
        <p className="text-[1.7vw] leading-[1.3] text-gain">Buy box minimum 15.5%</p>
      </div>

      <div className="absolute left-[36vw] top-[27vh] w-[25vw]">
        <div className="flex items-baseline justify-between border-b border-line pb-[1vh]">
          <p className="text-[1.6vw]">Equity multiple</p>
          <p className="deck-figure text-[2.4vw]">2.15x</p>
        </div>
        <div className="flex items-baseline justify-between border-b border-line py-[1vh]">
          <p className="text-[1.6vw]">Unlevered IRR</p>
          <p className="deck-figure text-[2.4vw]">10.9%</p>
        </div>
        <div className="flex items-baseline justify-between py-[1vh]">
          <p className="text-[1.6vw]">Yield on cost</p>
          <p className="deck-figure text-[2.4vw]">6.35%</p>
        </div>
        <p className="text-[1.6vw] font-medium leading-[1.35] text-signal">
          +100 bps over the 5.35% exit cap, short of the 125 bps minimum
        </p>
      </div>

      <div className="absolute left-[65vw] top-[27vh] h-[29vh] w-[29vw] bg-ink px-[2vw] py-[2vh] text-vellum">
        <p className="text-[1.6vw] leading-[1.2]">Engine verdict</p>
        <p className="deck-title mt-[0.6vh] whitespace-nowrap text-[2.2vw] text-gold">Negotiate</p>
        <p className="mt-[0.6vh] text-[1.5vw] leading-[1.2]">Over ceiling; spread too thin</p>
        <div className="mt-[1.4vh] flex gap-[3vw]">
          <div>
            <p className="deck-figure text-[3.2vw]">72/100</p>
            <p className="mt-[0.8vh] text-[1.5vw] leading-[1.2]">Score</p>
          </div>
          <div>
            <p className="deck-figure text-[3.2vw]">85%</p>
            <p className="mt-[0.8vh] text-[1.5vw] leading-[1.2]">Confidence</p>
          </div>
        </div>
      </div>

      <div className="absolute left-[6vw] top-[59vh] w-[55vw]">
        <h2 className="deck-title text-[1.9vw]">Scenarios at the ask</h2>
        <table className="ledger mt-[1.2vh]">
          <colgroup>
            <col className="w-[11vw]" />
            <col className="w-[12vw]" />
            <col className="w-[9vw]" />
            <col className="w-[7vw]" />
            <col className="w-[7vw]" />
            <col className="w-[9vw]" />
          </colgroup>
          <thead>
            <tr>
              <th>Case</th>
              <th>Rent growth</th>
              <th>Exit cap</th>
              <th>IRR</th>
              <th>EMx</th>
              <th>Spread</th>
            </tr>
          </thead>
          <tbody>
            <tr className="is-roomy">
              <td>Bear</td>
              <td>1.75%</td>
              <td>5.85%</td>
              <td className="font-semibold text-signal">9.1%</td>
              <td>1.50x</td>
              <td className="text-signal">41 bps</td>
            </tr>
            <tr className="is-roomy bg-shade">
              <td className="font-semibold">Base</td>
              <td>3.25%</td>
              <td>5.35%</td>
              <td className="font-semibold">17.6%</td>
              <td>2.15x</td>
              <td className="text-signal">100 bps</td>
            </tr>
            <tr className="is-roomy">
              <td>Bull</td>
              <td>4.50%</td>
              <td>5.00%</td>
              <td className="font-semibold text-gain">23.6%</td>
              <td>2.73x</td>
              <td>139 bps</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-[1.4vh] text-[1.5vw] leading-[1.3] text-muted">
          Bear adds 12% to hard costs. Bull takes 5% off.
        </p>
      </div>

      <div className="absolute left-[65vw] top-[59vh] w-[29vw]">
        <h2 className="deck-title text-[1.9vw]">Price guidance</h2>
        <table className="ledger mt-[1.2vh]">
          <colgroup>
            <col className="w-[10vw]" />
            <col className="w-[10vw]" />
            <col className="w-[9vw]" />
          </colgroup>
          <thead>
            <tr>
              <th>Offer</th>
              <th>Price</th>
              <th>vs ask</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Opening</td>
              <td>$24.68M</td>
              <td>-13.4%</td>
            </tr>
            <tr>
              <td>Target</td>
              <td>$26.54M</td>
              <td>-6.9%</td>
            </tr>
            <tr>
              <td className="font-semibold">Ceiling</td>
              <td className="font-semibold">$27.26M</td>
              <td>-4.4%</td>
            </tr>
            <tr>
              <td className="font-semibold text-signal">Ask</td>
              <td className="font-semibold text-signal">$28.50M</td>
              <td className="text-signal">0.0%</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
