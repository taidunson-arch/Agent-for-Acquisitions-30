export default function Diligence() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-bg font-body text-text">
      <div className="absolute left-0 top-0 flex h-[14vh] w-[100vw] items-center border-b-[0.5vh] border-gold bg-ink px-[6vw]">
        <h1 className="deck-title text-[3.6vw] text-vellum">Due diligence boundary</h1>
      </div>

      <p className="absolute left-[6vw] top-[16.5vh] w-[88vw] font-serif text-[2.3vw] leading-[1.25]">
        Trailing NOI does not reconcile, and two of four diligence items are past due.
      </p>

      <div className="absolute left-[6vw] top-[23.5vh] w-[38vw]">
        <h2 className="deck-title text-[1.9vw] text-signal">Flagged: OM against T-12</h2>
        <table className="ledger mt-[0.8vh]">
          <colgroup>
            <col className="w-[11vw]" />
            <col className="w-[10vw]" />
            <col className="w-[10vw]" />
            <col className="w-[7vw]" />
          </colgroup>
          <thead>
            <tr>
              <th>Metric</th>
              <th>OM</th>
              <th>T-12</th>
              <th>Gap</th>
            </tr>
          </thead>
          <tbody>
            <tr className="font-semibold text-signal">
              <td>Trailing NOI</td>
              <td>$1,842,000</td>
              <td>$1,703,180</td>
              <td>8.2%</td>
            </tr>
            <tr className="font-semibold text-signal">
              <td>OpEx ratio</td>
              <td>38.5%</td>
              <td>41.7%</td>
              <td>8.3%</td>
            </tr>
            <tr>
              <td>In-place rent</td>
              <td>$1,465</td>
              <td>$1,452</td>
              <td>0.9%</td>
            </tr>
            <tr>
              <td>Units</td>
              <td>168</td>
              <td>168</td>
              <td>0.0%</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="absolute left-[48vw] top-[23.5vh] w-[46vw]">
        <h2 className="deck-title text-[1.9vw]">Checklist at December 25</h2>
        <table className="ledger mt-[0.8vh]">
          <colgroup>
            <col className="w-[15.5vw]" />
            <col className="w-[12.5vw]" />
            <col className="w-[6vw]" />
            <col className="w-[12vw]" />
          </colgroup>
          <thead>
            <tr>
              <th>Item</th>
              <th className="is-text">Owner</th>
              <th className="is-text">Due</th>
              <th className="is-text">Status</th>
            </tr>
          </thead>
          <tbody>
            <tr className="font-semibold text-signal">
              <td>NOI add-backs</td>
              <td className="is-text">Acq. Analyst</td>
              <td className="is-text">Dec 22</td>
              <td className="is-text">Flagged, late</td>
            </tr>
            <tr className="font-semibold text-signal">
              <td>Tax reassessment</td>
              <td className="is-text">Tax Consultant</td>
              <td className="is-text">Dec 24</td>
              <td className="is-text">In progress, late</td>
            </tr>
            <tr>
              <td>PCA and GC walk</td>
              <td className="is-text">Construction</td>
              <td className="is-text">Dec 29</td>
              <td className="is-text">Open</td>
            </tr>
            <tr>
              <td>Freddie Mac quote</td>
              <td className="is-text">Capital Markets</td>
              <td className="is-text">Dec 19</td>
              <td className="is-text text-gain">Cleared</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="absolute left-[6vw] top-[55vh] w-[38vw]">
        <h2 className="deck-title text-[1.9vw] text-signal">Document red flags</h2>
        <div className="mt-[1vh] border-t-2 border-ink text-[1.55vw] leading-[1.3]">
          <p className="border-b border-line py-[0.8vh]">Broker omits ~$115K/yr tax reassessment</p>
          <p className="border-b border-line py-[0.8vh]">Insurance up 22% at the Q3 renewal</p>
          <p className="border-b border-line py-[0.8vh]">4 units over 60 days late, $14.2K owed</p>
          <p className="py-[0.8vh]">Model uses the OM&apos;s 38.5% OpEx, not 41.7%</p>
        </div>
      </div>

      <div className="absolute left-[48vw] top-[55vh] w-[46vw]">
        <h2 className="deck-title text-[1.9vw] text-gain">Verified by the engine</h2>
        <div className="mt-[1vh] border-t-2 border-ink text-[1.55vw] leading-[1.3]">
          <p className="border-b border-line py-[0.8vh]">OM, rent roll and T-12 all parsed</p>
          <p className="border-b border-line py-[0.8vh]">7 of 7 metrics tie on recompute</p>
          <p className="border-b border-line py-[0.8vh]">Loan sizing, bound by DSCR at $20.98M</p>
          <p className="py-[0.8vh]">3 comps logged; 6.15% rate vs 6.35% benchmark</p>
        </div>
      </div>

      <div className="absolute left-0 top-[83vh] h-[17vh] w-[100vw] bg-ink text-vellum">
        <div className="absolute left-[6vw] top-[2.2vh] w-[38vw]">
          <h2 className="deck-title text-[1.8vw]">Limits of this deck</h2>
          <p className="mt-[1vh] text-[1.6vw] leading-[1.35]">
            A model on seeded data, not an appraisal. Comps and documents are as logged in the app.
          </p>
        </div>
        <div className="absolute left-[48vw] top-[2.2vh] w-[46vw]">
          <h2 className="deck-title text-[1.8vw] text-gold">Decision requested</h2>
          <p className="mt-[1vh] text-[1.6vw] leading-[1.35]">
            Authorize an LOI at a $26.54M target and $27.26M ceiling, issued only once trailing NOI is reconciled.
          </p>
        </div>
      </div>
    </div>
  );
}
