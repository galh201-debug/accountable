import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthGate } from "./auth/AuthGate";
import { Shell } from "./components/Shell";
import { ToastProvider } from "./components/Toast";
import { DashboardPage } from "./features/dashboard/DashboardPage";
import { PipelinePage } from "./features/pipeline/PipelinePage";
import { ContactPage, DealPage, OrganizationPage } from "./features/records/DetailPages";
import { ContactsPage, DealsPage, OrganizationsPage } from "./features/records/ListPages";

export function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
}

export function NotFound() {
  return (
    <div className="panel state">
      <h3>Page not found</h3>
      <p>Use the menu on the left to get back to your records.</p>
    </div>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<DashboardPage />} />
        <Route path="organizations" element={<OrganizationsPage />} />
        <Route path="organizations/:id" element={<OrganizationPage />} />
        <Route path="contacts" element={<ContactsPage />} />
        <Route path="contacts/:id" element={<ContactPage />} />
        <Route path="deals" element={<DealsPage />} />
        <Route path="deals/:id" element={<DealPage />} />
        <Route path="pipeline" element={<PipelinePage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <QueryClientProvider client={makeQueryClient()}>
      <ToastProvider>
        <AuthGate>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthGate>
      </ToastProvider>
    </QueryClientProvider>
  );
}
