export default function Waterfall() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-bg font-body text-text">
      <div className="absolute left-0 top-0 flex h-[14vh] w-[100vw] items-center border-b-[0.5vh] border-gold bg-ink px-[6vw]">
        <h1 className="deck-title text-[3.6vw] text-vellum">LP/GP waterfall</h1>
      </div>

      <p className="absolute left-[6vw] top-[17.5vh] w-[88vw] font-serif text-[2.3vw] leading-[1.25]">
        LPs earn 16.3% after promote. The tier above 18% is never reached.
      </p>

      <div className="absolute left-[6vw] top-[28vh] w-[27vw]">
        <p className="deck-figure text-[6.4vw] text-signal">$1.17M</p>
        <p className="mt-[1.4vh] text-[1.7vw] leading-[1.35]">
          GP promote, on top of its 10% pro rata share
        </p>
      </div>

      <div className="absolute left-[6vw] top-[52vh] w-[27vw]">
        <table className="ledger">
          <colgroup>
            <col className="w-[10vw]" />
            <col className="w-[8.5vw]" />
            <col className="w-[8.5vw]" />
          </colgroup>
          <thead>
            <tr>
              <th>Partner</th>
              <th>LP</th>
              <th>GP</th>
            </tr>
          </thead>
          <tbody>
            <tr className="is-roomy">
              <td>IRR</td>
              <td className="font-semibold">16.3%</td>
              <td className="font-semibold">27.7%</td>
            </tr>
            <tr className="is-roomy">
              <td>Multiple</td>
              <td className="font-semibold">2.04x</td>
              <td className="font-semibold">3.14x</td>
            </tr>
            <tr className="is-roomy">
              <td>Equity in</td>
              <td>$10.65M</td>
              <td>$1.18M</td>
            </tr>
            <tr className="is-roomy">
              <td>Paid out</td>
              <td>$21.73M</td>
              <td>$3.71M</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="absolute left-[37vw] top-[27vh] w-[57vw]">
        <table className="ledger">
          <colgroup>
            <col className="w-[19vw]" />
            <col className="w-[8vw]" />
            <col className="w-[10vw]" />
            <col className="w-[10vw]" />
            <col className="w-[10vw]" />
          </colgroup>
          <thead>
            <tr>
              <th>Tier</th>
              <th>LP/GP</th>
              <th>LP $</th>
              <th>GP $</th>
              <th>Total $</th>
            </tr>
          </thead>
          <tbody>
            <tr className="is-roomy">
              <td>Capital + 8% pref</td>
              <td>90/10</td>
              <td>15,649,596</td>
              <td>1,738,844</td>
              <td>17,388,440</td>
            </tr>
            <tr className="is-roomy">
              <td>8% to 13% IRR</td>
              <td>80/20</td>
              <td>3,532,363</td>
              <td>883,091</td>
              <td>4,415,454</td>
            </tr>
            <tr className="is-roomy">
              <td>13% to 18% IRR</td>
              <td>70/30</td>
              <td>2,548,994</td>
              <td>1,092,426</td>
              <td>3,641,420</td>
            </tr>
            <tr className="is-roomy text-muted">
              <td>Above 18% IRR</td>
              <td>60/40</td>
              <td>0</td>
              <td>0</td>
              <td>0</td>
            </tr>
            <tr className="is-total is-roomy bg-shade">
              <td>Total distributions</td>
              <td />
              <td>21,730,953</td>
              <td>3,714,361</td>
              <td>25,445,314</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="absolute left-[37vw] top-[66vh] w-[57vw]">
        <h2 className="deck-title text-[1.9vw]">Where the $25.45M goes</h2>
        <div className="mt-[1.8vh] flex h-[11vh] w-[57vw]">
          <div className="flex h-[11vh] w-[68.3%] items-center bg-ink px-[1.4vw]">
            <p className="deck-figure text-[2.8vw] text-vellum">68.3%</p>
          </div>
          <div className="flex h-[11vh] w-[17.4%] items-center bg-gold px-[1.2vw]">
            <p className="deck-figure text-[2.2vw] text-ink">17.4%</p>
          </div>
          <div className="flex h-[11vh] w-[14.3%] items-center bg-signal px-[1.2vw]">
            <p className="deck-figure text-[2.2vw] text-vellum">14.3%</p>
          </div>
        </div>
        <div className="mt-[1.2vh] flex w-[57vw] text-[1.5vw] leading-[1.3]">
          <p className="w-[68.3%]">Capital + 8% pref</p>
          <p className="w-[17.4%] whitespace-nowrap">8-13%</p>
          <p className="w-[14.3%] whitespace-nowrap">13-18%</p>
        </div>
      </div>
    </div>
  );
}
