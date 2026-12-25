import { Link, useLocation, Route, Switch, Redirect } from "wouter";
import { ArrowUpRight, Landmark, LockKeyhole } from "lucide-react";
import { useAuth, useClerk } from "@clerk/react";
import { useGetAccess, useListDeals } from "@workspace/api-client-react";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { Login, Register } from "../committee/session";
import { Identity, useIdentity } from "./identity";
import { PageHead } from "../components/shell";
import { usd, STAGE_LABEL, pct } from "../lib/fmt";
import "./door.css";
function Drawing() {
  return (
    <svg
      viewBox="0 0 620 580"
      className="w-full"
      fill="none"
      role="img"
      aria-label="Architectural elevation of a stepped apartment building"
    >
      <defs>
        <pattern id="grid" width="30" height="30" patternUnits="userSpaceOnUse">
          <path d="M30 0H0V30" stroke="#dac996" strokeOpacity=".12" />
        </pattern>
        <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 5L5 0" stroke="#c2ab78" opacity=".35" />
        </pattern>
      </defs>
      <rect width="620" height="580" fill="url(#grid)" />
      <circle cx="342" cy="234" r="174" stroke="#ab915a" opacity=".55" />
      <g stroke="#c7aa70" strokeWidth=".8">
        <path
          d="M18 505H610M27 512H587M44 104H593M297 33V550M76 64V540M543 86V540"
          opacity=".55"
        />
        {[
          [302, 76, 5, 9],
          [90, 170, 5, 7],
          [194, 261, 4, 5],
          [385, 356, 4, 3],
        ].map(([x, y, n, h], i) => {
          const width = n * 39,
            height = h * 45;
          return (
            <g key={i} transform={`translate(${x},${y})`}>
              <path fill="#201f1b" d={`M0 0h${width}v${height}H0z`} />
              <path fill="#201f1b" d={`M${width} 0l48 23v${height}l-48 -23z`} />
              <path
                fill="url(#hatch)"
                d={`M${width} 0l48 23v${height}l-48 -23z`}
              />
              {Array.from({ length: h }, (_, r) => (
                <g key={r} transform={`translate(0,${r * 45})`}>
                  <path
                    d={`M-5 0h${width + 10}l48 23v4l-48 -23H-5ZM${width + 5} 0v4`}
                    fill="#26241f"
                  />
                  {Array.from({ length: n }, (_, j) => (
                    <g key={j} transform={`translate(${j * 39},0)`}>
                      <path
                        d="M0 4V45M5 40V10H33V40ZM19 10V40M5 19H33"
                        fill={(j + r * 2 + i) % 7 === 2 ? "#665435" : "#171814"}
                      />
                      <path d="M0 31H39M0 34H39M8 31V45M16 31V45M24 31V45M32 31V45" />
                    </g>
                  ))}
                </g>
              ))}
            </g>
          );
        })}
        <path
          d="M53 481H385V505H53ZM67 481V505M105 481V505M143 481V505M181 481V505M219 481V505M257 481V505M295 481V505M333 481V505"
          fill="#24231e"
        />
        <path d="M36 105v400m-5-395 10-10m-10 410 10-10m35 35h467m-472 5 10-10m457 10 10-10" />
      </g>
    </svg>
  );
}
function Entry({ children }: { children?: ReactNode }) {
  return (
    <main className="acq-entry">
      <header>
        <span className="font-display text-2xl">
          <span className="text-gold">◇ </span> ACQ
          <span className="text-gold">/4.0</span>
        </span>
        <span className="flex gap-2 items-center">
          <LockKeyhole size={14} /> Private workspace
        </span>
      </header>
      <section>
        <article>
          <div className="flex gap-3 items-center font-mono uppercase tracking-[.18em] text-xs">
            <Landmark size={17} /> Office of Acquisitions
          </div>
          <h1>
            Investment
            <br />
            workbench<span className="text-[#967331]">.</span>
          </h1>
          {children ?? (
            <>
              <p>
                Underwrite real estate deals, assess portfolio risk and prepare
                for investment committee review.
              </p>
              <div className="flex flex-wrap gap-4 mt-8 items-center">
                <Link
                  className="acq-enter"
                  href={
                    "/sign-in?redirect_url=" +
                    encodeURIComponent(window.location.href)
                  }
                >
                  Sign in <ArrowUpRight size={17} />
                </Link>
                <Link
                  className="text-sm underline underline-offset-4"
                  href="/sign-up"
                >
                  Create account
                </Link>
              </div>
              <div className="mt-7 text-xs text-muted-foreground">
                Use the email authorized by your firm administrator.
              </div>
            </>
          )}
        </article>
        <figure>
          <Drawing />
          <figcaption>
            FIG. 01 &nbsp; / &nbsp; MULTIFAMILY <span>FRONT ELEVATION</span>
          </figcaption>
        </figure>
      </section>
    </main>
  );
}
export function SignOut() {
  const { signOut } = useClerk();
  return (
    <button
      className="underline text-sm underline-offset-4"
      onClick={() => signOut({ redirectUrl: import.meta.env.BASE_URL })}
    >
      Sign out
    </button>
  );
}
function Private({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const access = useGetAccess({
    query: {
      queryKey: ["/api/access", userId],
      gcTime: 0,
      retry: false,
      refetchOnMount: "always",
      staleTime: 15000,
      refetchOnWindowFocus: true,
    },
  });
  if (access.isError)
    return (
      <Entry>
        <p>
          Portfolio access is not available. Verify your primary email and ask
          your firm administrator to authorize that address.
        </p>
        <div className="mt-6 flex gap-4">
          <button className="acq-enter" onClick={() => access.refetch()}>
            Check access
          </button>
          <SignOut />
        </div>
      </Entry>
    );
  if (!access.data)
    return (
      <Entry>
        <p>Checking portfolio access…</p>
      </Entry>
    );
  return (
    <Identity.Provider value={access.data}>
      <PrivateCache
        key={
          access.data.actor + ":" + access.data.firm + ":" + access.data.role
        }
      >
        {children}
      </PrivateCache>
    </Identity.Provider>
  );
}
function PrivateCache({ children }: { children: ReactNode }) {
  const outside=useQueryClient();
  const {userId}=useAuth();
  const check=(error:unknown)=>{
    const status=(error as {status?:number})?.status;
    if(status===401 || status===403) void outside.invalidateQueries({queryKey:["/api/access",userId]});
  };
  const [client] = useState(
    () =>
      new QueryClient({
        queryCache:new QueryCache({onError:check}),
        mutationCache:new MutationCache({onError:check}),
        defaultOptions: {
          queries: {
            retry: false,
            staleTime: 15000,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
export function FrontDoor({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const [loc] = useLocation();
  if (!isLoaded)
    return (
      <Entry>
        <p>Opening the workbench…</p>
      </Entry>
    );
  if (isSignedIn)
    return loc.startsWith("/sign-") ? (
      <Redirect to="/" />
    ) : (
      <Private key={userId}>{children}</Private>
    );
  return (
    <Switch>
      <Route path="/sign-in/*?" component={Login} />
      <Route path="/sign-up/*?" component={Register} />
      <Route>
        <Entry />
      </Route>
    </Switch>
  );
}
export function ReadOnlyPipeline() {
  const { role } = useIdentity(),
    q = useListDeals();
  return (
    <>
      <PageHead kicker="Investment desk · Read only" title="Deal pipeline" />
      <section className="panel overflow-auto">
        <table className="dt w-full whitespace-nowrap">
          <thead>
            <tr>
              {["Property", "Market", "Stage", "Asking price", "IRR", ""].map(
                (x) => (
                  <th key={x}>{x}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {q.data?.map((d) => (
              <tr key={d.id}>
                <td>{d.dealName}</td>
                <td>{d.market}</td>
                <td>{STAGE_LABEL[d.stage]}</td>
                <td>{usd(d.askingPrice, false)}</td>
                <td>{pct(d.leveredIrrPct)}</td>
                <td>
                  {role !== "viewer" && (
                    <Link className="underline" href={"/committee/" + d.id}>
                      Review →
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!q.data?.length && (
          <p className="p-4">
            {q.isError
              ? "Pipeline unavailable"
              : q.isLoading
                ? "Loading…"
                : "No deals yet."}
          </p>
        )}
      </section>
    </>
  );
}
