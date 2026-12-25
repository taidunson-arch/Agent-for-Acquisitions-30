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
        <p className="deck-figure text-[6.4vw] text-signal">$1.25M</p>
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
              <td className="font-semibold">27.6%</td>
            </tr>
            <tr className="is-roomy">
              <td>Multiple</td>
              <td className="font-semibold">2.03x</td>
              <td className="font-semibold">3.21x</td>
            </tr>
            <tr className="is-roomy">
              <td>Equity in</td>
              <td>$10.65M</td>
              <td>$1.18M</td>
            </tr>
            <tr className="is-roomy">
              <td>Paid out</td>
              <td>$21.65M</td>
              <td>$3.80M</td>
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
              <td>15,207,751</td>
              <td>1,689,750</td>
              <td>16,897,501</td>
            </tr>
            <tr className="is-roomy">
              <td>8% to 13% IRR</td>
              <td>80/20</td>
              <td>3,663,327</td>
              <td>915,832</td>
              <td>4,579,159</td>
            </tr>
            <tr className="is-roomy">
              <td>13% to 18% IRR</td>
              <td>70/30</td>
              <td>2,778,057</td>
              <td>1,190,596</td>
              <td>3,968,653</td>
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
              <td>21,649,136</td>
              <td>3,796,178</td>
              <td>25,445,314</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="absolute left-[37vw] top-[66vh] w-[57vw]">
        <h2 className="deck-title text-[1.9vw]">Where the $25.45M goes</h2>
        <div className="mt-[1.8vh] flex h-[11vh] w-[57vw]">
          <div className="flex h-[11vh] w-[66.4%] items-center bg-ink px-[1.4vw]">
            <p className="deck-figure text-[2.8vw] text-vellum">66.4%</p>
          </div>
          <div className="flex h-[11vh] w-[18.0%] items-center bg-gold px-[1.2vw]">
            <p className="deck-figure text-[2.2vw] text-ink">18.0%</p>
          </div>
          <div className="flex h-[11vh] w-[15.6%] items-center bg-signal px-[1.2vw]">
            <p className="deck-figure text-[2.2vw] text-vellum">15.6%</p>
          </div>
        </div>
        <div className="mt-[1.2vh] flex w-[57vw] text-[1.5vw] leading-[1.3]">
          <p className="w-[66.4%]">Capital + 8% pref</p>
          <p className="w-[18.0%] whitespace-nowrap">8-13%</p>
          <p className="w-[15.6%] whitespace-nowrap">13-18%</p>
        </div>
      </div>
    </div>
  );
}
