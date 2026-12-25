import {Session,Login,Register} from "./committee/session";
import Committee from "./pages/committee";
import Learning from "./pages/learning";
import Risk from "./pages/risk";
import Execution from "./pages/execution";
import Strategy from "./pages/strategy";
import Markets from "./pages/markets";
import Intake from "@/pages/intake";
import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import { Shell } from '@/components/shell';
import Dashboard from '@/pages/dashboard';
import Pipeline from '@/pages/pipeline';
import DealPage from '@/pages/deal';
import Compare from '@/pages/compare';
import BuyBoxes from '@/pages/buy-boxes';

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 15_000 } } });

function Router() {
  return (
    <Shell>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={Dashboard} />
          <Route path="/execution/:id" component={Execution} />
          <Route path="/sign-in/*?"><Session><Login/></Session></Route>
          <Route path="/sign-up/*?"><Session><Register/></Session></Route>
          <Route path="/committee/:id?"><Session><Committee/></Session></Route>
          <Route path="/learning/:id?" component={Learning} />
          <Route path="/risk/:id?" component={Risk} />
          <Route path="/strategy" component={Strategy} />
          <Route path="/markets/:city?" component={Markets} />
          <Route path="/intake/:id?" component={Intake} />
          <Route path="/pipeline" component={Pipeline} />
          <Route path="/deals/:id" component={DealPage} />
          <Route path="/compare" component={Compare} />
          <Route path="/buy-boxes" component={BuyBoxes} />
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
    </Shell>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
