import { ClerkProvider, SignIn, SignUp, useClerk } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { useEffect, useRef, type ReactNode } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
function stripBase(path: string) {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}
const appearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoImageUrl: `${window.location.origin}${basePath}/committee-logo.svg`,
    logoLinkUrl: basePath || "/",
  },
  variables: {
    colorPrimary: "#25231f",
    colorForeground: "#201c16",
    colorBackground: "#f8f5ee",
    colorMutedForeground: "#595347",
    colorInput: "#ffffff",
    colorInputForeground: "#171511",
    colorNeutral: "#201c16",
    colorDanger: "#932b14",
    fontFamily: "IBM Plex Sans, sans-serif",
    borderRadius: "2px",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-white w-[440px] max-w-full overflow-hidden",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-black",
    headerSubtitle: "text-stone-700",
    formFieldLabel: "text-stone-900",
    socialButtonsBlockButtonText: "text-black",
    footerActionLink: "text-stone-950 underline",
    footerActionText: "text-stone-700",
    dividerText: "text-stone-700",
    identityPreviewEditButton: "text-black",
    formFieldSuccessText: "text-green-900",
    alertText: "text-red-900",
    formButtonPrimary: "bg-black text-white",
  },
};
function SessionSync() {
  const q = useQueryClient(),
    { addListener } = useClerk(),
    prev = useRef<string | null | undefined>(undefined);
  useEffect(
    () =>
      addListener(({ user }) => {
        const id = user?.id ?? null;
        if (id !== prev.current) {
          prev.current = id;
          q.invalidateQueries({
            predicate: (x) => String(x.queryKey[0]).includes("committee"),
          });
        }
      }),
    [addListener, q],
  );
  return null;
}
export function Session({ children }: { children: ReactNode }) {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={appearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      signInFallbackRedirectUrl={`${basePath}/committee`}
      signUpFallbackRedirectUrl={`${basePath}/committee`}
      localization={{
        signIn: {
          start: {
            title: "Committee sign-in",
            subtitle: "Use your assigned investment team account.",
          },
        },
        signUp: {
          start: {
            title: "Register your account",
            subtitle: "Committee roles require separate authorization.",
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <SessionSync />
      {children}
    </ClerkProvider>
  );
}
export function Login() {
  return (
    <div className="py-12">
      <SignIn
        routing="path"
        path={`${basePath}/sign-in`}
        signUpUrl={`${basePath}/sign-up`}
      />
    </div>
  );
}
export function Register() {
  return (
    <div className="py-12">
      <SignUp
        routing="path"
        path={`${basePath}/sign-up`}
        signInUrl={`${basePath}/sign-in`}
      />
    </div>
  );
}
