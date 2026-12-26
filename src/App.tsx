import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { DashboardPage } from './pages/DashboardPage'
import { IntakePage } from './pages/intake/IntakePage'
import { IntakeDetailPage } from './pages/intake/IntakeDetailPage'
import { CataloguePage } from './pages/catalogue/CataloguePage'
import { CatalogueDetailPage } from './pages/catalogue/CatalogueDetailPage'
import { StockPage } from './pages/stock/StockPage'
import { CutJobsPage } from './pages/cutJobs/CutJobsPage'
import { CutJobDetailPage } from './pages/cutJobs/CutJobDetailPage'
import { OrdersPage } from './pages/orders/OrdersPage'
import { OrderDetailPage } from './pages/orders/OrderDetailPage'
import { CostsPage } from './pages/costs/CostsPage'
import { ReportsPage } from './pages/reports/ReportsPage'
import { SettingsPage } from './pages/settings/SettingsPage'

export function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/intake" element={<IntakePage />} />
          <Route path="/intake/:id" element={<IntakeDetailPage />} />
          <Route path="/catalogue" element={<CataloguePage />} />
          <Route path="/catalogue/:id" element={<CatalogueDetailPage />} />
          <Route path="/stock" element={<StockPage />} />
          <Route path="/cut-jobs" element={<CutJobsPage />} />
          <Route path="/cut-jobs/:id" element={<CutJobDetailPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/orders/:id" element={<OrderDetailPage />} />
          <Route path="/costs" element={<CostsPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  )
}

export default App
