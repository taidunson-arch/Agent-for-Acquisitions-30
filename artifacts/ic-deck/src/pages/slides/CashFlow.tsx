export default function CashFlow() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-bg font-body text-text">
      <div className="absolute left-0 top-0 flex h-[14vh] w-[100vw] items-center border-b-[0.5vh] border-gold bg-ink px-[6vw]">
        <h1 className="deck-title text-[3.6vw] text-vellum">5-year DCF</h1>
      </div>

      <p className="absolute left-[6vw] top-[17.5vh] w-[88vw] font-serif text-[2.3vw] leading-[1.25]">
        The sale supplies 88% of equity distributions. Operating cash flow is thin.
      </p>

      <div className="absolute left-[6vw] top-[24.2vh] w-[63.5vw]">
        <table className="ledger [&_td]:!px-[0.2vw] [&_td:first-child]:!pl-0">
          <colgroup>
            <col className="w-[12vw]" />
            <col className="w-[10.3vw]" />
            <col className="w-[10.3vw]" />
            <col className="w-[10.3vw]" />
            <col className="w-[10.3vw]" />
            <col className="w-[10.3vw]" />
          </colgroup>
          <thead>
            <tr>
              <th>Dollars</th>
              <th>Year 1</th>
              <th>Year 2</th>
              <th>Year 3</th>
              <th>Year 4</th>
              <th>Year 5</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>PGI</td>
              <td>2,953,440</td>
              <td>3,340,840</td>
              <td>3,632,252</td>
              <td>3,750,301</td>
              <td>3,872,185</td>
            </tr>
            <tr>
              <td>Vacancy</td>
              <td>-191,974</td>
              <td>-200,450</td>
              <td>-217,935</td>
              <td>-225,018</td>
              <td>-232,331</td>
            </tr>
            <tr>
              <td>Other income</td>
              <td>151,881</td>
              <td>172,721</td>
              <td>187,787</td>
              <td>193,891</td>
              <td>200,192</td>
            </tr>
            <tr className="is-total">
              <td>EGI</td>
              <td>2,913,347</td>
              <td>3,313,111</td>
              <td>3,602,105</td>
              <td>3,719,173</td>
              <td>3,840,046</td>
            </tr>
            <tr>
              <td>OpEx</td>
              <td>-1,121,639</td>
              <td>-1,289,898</td>
              <td>-1,418,189</td>
              <td>-1,480,753</td>
              <td>-1,546,078</td>
            </tr>
            <tr>
              <td>Reserves</td>
              <td>-50,400</td>
              <td>-51,786</td>
              <td>-53,210</td>
              <td>-54,673</td>
              <td>-56,177</td>
            </tr>
            <tr className="is-total bg-shade">
              <td>NOI</td>
              <td>1,741,308</td>
              <td>1,971,427</td>
              <td>2,130,706</td>
              <td>2,183,746</td>
              <td>2,237,792</td>
            </tr>
            <tr>
              <td>Debt service</td>
              <td>-1,290,142</td>
              <td>-1,290,142</td>
              <td>-1,533,641</td>
              <td>-1,533,641</td>
              <td>-1,533,641</td>
            </tr>
            <tr className="is-total">
              <td>Cash flow</td>
              <td>451,166</td>
              <td>681,285</td>
              <td>597,065</td>
              <td>650,106</td>
              <td>704,151</td>
            </tr>
            <tr>
              <td>DSCR</td>
              <td>1.35x</td>
              <td>1.53x</td>
              <td>1.39x</td>
              <td>1.42x</td>
              <td>1.46x</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="absolute left-[72vw] top-[25.5vh] w-[22vw]">
        <h2 className="deck-title text-[1.8vw] leading-[1.15]">Cash flow after debt</h2>
        <p className="mt-[0.4vh] text-[1.5vw] leading-[1.3] text-muted">$ thousands, before sale</p>
        <div className="mt-[1vh] flex h-[26vh] items-end justify-between border-b-2 border-ink">
          <div className="w-[3.6vw]">
            <p className="text-center font-mono text-[1.5vw] leading-[1.5]">451</p>
            <div className="h-[13.45vh] bg-signal" />
          </div>
          <div className="w-[3.6vw]">
            <p className="text-center font-mono text-[1.5vw] leading-[1.5]">681</p>
            <div className="h-[20.32vh] bg-signal" />
          </div>
          <div className="w-[3.6vw]">
            <p className="text-center font-mono text-[1.5vw] leading-[1.5]">597</p>
            <div className="h-[17.81vh] bg-signal" />
          </div>
          <div className="w-[3.6vw]">
            <p className="text-center font-mono text-[1.5vw] leading-[1.5]">650</p>
            <div className="h-[19.39vh] bg-signal" />
          </div>
          <div className="w-[3.6vw]">
            <p className="text-center font-mono text-[1.5vw] leading-[1.5]">704</p>
            <div className="h-[21vh] bg-signal" />
          </div>
        </div>
        <div className="mt-[0.6vh] flex justify-between text-center text-[1.5vw] leading-[1.3]">
          <p className="w-[3.6vw]">Y1</p>
          <p className="w-[3.6vw]">Y2</p>
          <p className="w-[3.6vw]">Y3</p>
          <p className="w-[3.6vw]">Y4</p>
          <p className="w-[3.6vw]">Y5</p>
        </div>
        <p className="mt-[1.6vh] text-[1.6vw] leading-[1.35]">
          Amortization starts in Year 3. On those payments, Year 1 DSCR would be 1.14x.
        </p>
      </div>

      <div className="absolute left-0 top-[83vh] flex h-[17vh] w-[100vw] items-center bg-ink px-[6vw] text-vellum">
        <div className="w-[22vw]">
          <p className="deck-figure text-[3vw]">$43.19M</p>
          <p className="mt-[1.2vh] text-[1.5vw] leading-[1.2]">Exit value, 5.35% cap</p>
        </div>
        <div className="w-[22vw]">
          <p className="deck-figure text-[3vw]">$42.54M</p>
          <p className="mt-[1.2vh] text-[1.5vw] leading-[1.2]">Net sale, 1.5% costs</p>
        </div>
        <div className="w-[22vw]">
          <p className="deck-figure text-[3vw]">-$20.18M</p>
          <p className="mt-[1.2vh] text-[1.5vw] leading-[1.2]">Loan payoff</p>
        </div>
        <div className="w-[22vw]">
          <p className="deck-figure text-[3vw] text-gold">$22.36M</p>
          <p className="mt-[1.2vh] text-[1.5vw] leading-[1.2]">Sale proceeds to equity</p>
        </div>
      </div>
    </div>
  );
}
