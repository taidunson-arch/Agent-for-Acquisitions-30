export default function CapitalStack() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-bg font-body text-text">
      <div className="absolute left-0 top-0 flex h-[14vh] w-[100vw] items-center border-b-[0.5vh] border-gold bg-ink px-[6vw]">
        <h1 className="deck-title text-[3.6vw] text-vellum">Basis and capital stack</h1>
      </div>

      <p className="absolute left-[6vw] top-[17.5vh] w-[88vw] font-serif text-[2.3vw] leading-[1.25]">
        Debt service coverage caps the loan $1.33M below the 68% LTC request.
      </p>

      <div className="absolute left-[6vw] top-[26vh] w-[52vw]">
        <table className="ledger">
          <colgroup>
            <col className="w-[19vw]" />
            <col className="w-[12vw]" />
            <col className="w-[8vw]" />
            <col className="w-[7vw]" />
            <col className="w-[6vw]" />
          </colgroup>
          <thead>
            <tr>
              <th className="!text-ink">Uses</th>
              <th>Amount</th>
              <th>Per unit</th>
              <th>Per SF</th>
              <th>Share</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Purchase at ask</td>
              <td>$28,500,000</td>
              <td>169,643</td>
              <td>188.49</td>
              <td>86.9%</td>
            </tr>
            <tr>
              <td>Closing costs</td>
              <td>570,000</td>
              <td>3,393</td>
              <td>3.77</td>
              <td>1.7%</td>
            </tr>
            <tr>
              <td>Hard costs</td>
              <td>3,150,000</td>
              <td>18,750</td>
              <td>20.83</td>
              <td>9.6%</td>
            </tr>
            <tr>
              <td>Soft costs</td>
              <td>252,000</td>
              <td>1,500</td>
              <td>1.67</td>
              <td>0.8%</td>
            </tr>
            <tr>
              <td>Contingency</td>
              <td>340,200</td>
              <td>2,025</td>
              <td>2.25</td>
              <td>1.0%</td>
            </tr>
            <tr className="is-total bg-shade">
              <td>Total uses</td>
              <td>$32,812,200</td>
              <td>195,311</td>
              <td>217.01</td>
              <td>100.0%</td>
            </tr>
          </tbody>
        </table>

        <table className="ledger mt-[3.4vh]">
          <colgroup>
            <col className="w-[19vw]" />
            <col className="w-[12vw]" />
            <col className="w-[8vw]" />
            <col className="w-[7vw]" />
            <col className="w-[6vw]" />
          </colgroup>
          <thead>
            <tr>
              <th className="!text-ink">Sources</th>
              <th>Amount</th>
              <th>Per unit</th>
              <th>Per SF</th>
              <th>Share</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Senior loan</td>
              <td>$20,977,920</td>
              <td>124,869</td>
              <td>138.74</td>
              <td>63.9%</td>
            </tr>
            <tr>
              <td>LP equity</td>
              <td>10,650,852</td>
              <td>63,398</td>
              <td>70.44</td>
              <td>32.5%</td>
            </tr>
            <tr>
              <td>GP equity</td>
              <td>1,183,428</td>
              <td>7,044</td>
              <td>7.83</td>
              <td>3.6%</td>
            </tr>
            <tr className="is-total bg-shade">
              <td>Total sources</td>
              <td>$32,812,200</td>
              <td>195,311</td>
              <td>217.01</td>
              <td>100.0%</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="absolute left-[62vw] top-[27vh] w-[32vw]">
        <p className="deck-figure text-[5.6vw]">$32.81M</p>
        <p className="mt-[1vh] text-[1.7vw] leading-[1.3]">Total cost, 168 units</p>
        <div className="mt-[1.8vh] flex h-[5vh] w-[32vw]">
          <div className="h-[5vh] w-[63.9%] bg-ink" />
          <div className="h-[5vh] w-[32.5%] bg-gold" />
          <div className="h-[5vh] w-[3.6%] bg-signal" />
        </div>
        <div className="mt-[0.8vh] flex w-[32vw] justify-between text-[1.5vw] leading-[1.3]">
          <p>Senior 63.9%</p>
          <p className="whitespace-nowrap">LP 32.5%, GP 3.6%</p>
        </div>
      </div>

      <div className="absolute left-[62vw] top-[54.5vh] w-[32vw]">
        <h2 className="deck-title text-[1.9vw]">Loan size by lender test</h2>
        <div className="mt-[1.6vh] flex flex-col gap-[1.3vh] text-[1.5vw] leading-[1.2]">
          <div className="flex items-center font-semibold text-signal">
            <p className="w-[11vw] whitespace-nowrap">1.25x DSCR</p>
            <div className="w-[12.5vw]"><div className="h-[2.4vh] w-[9.62vw] bg-signal" /></div>
            <p className="w-[8.5vw] text-right font-mono">$20.98M</p>
          </div>
          <div className="flex items-center">
            <p className="w-[11vw] whitespace-nowrap">68% LTC</p>
            <div className="w-[12.5vw]"><div className="h-[2.4vh] w-[10.23vw] bg-stone" /></div>
            <p className="w-[8.5vw] text-right font-mono">$22.31M</p>
          </div>
          <div className="flex items-center">
            <p className="w-[11vw] whitespace-nowrap">7.5% yield</p>
            <div className="w-[12.5vw]"><div className="h-[2.4vh] w-[11.72vw] bg-stone" /></div>
            <p className="w-[8.5vw] text-right font-mono">$25.56M</p>
          </div>
          <div className="flex items-center">
            <p className="w-[11vw] whitespace-nowrap">70% LTV</p>
            <div className="w-[12.5vw]"><div className="h-[2.4vh] w-[12.5vw] bg-stone" /></div>
            <p className="w-[8.5vw] text-right font-mono">$27.26M</p>
          </div>
        </div>
        <div className="mt-[2.6vh] border-t border-ink pt-[1.4vh] text-[1.7vw] leading-[1.4]">
          <p>DSCR binds: 63.93% LTC</p>
          <p>6.15% rate, 24 months interest-only</p>
          <p>30-year amortization after that</p>
        </div>
      </div>
    </div>
  );
}
