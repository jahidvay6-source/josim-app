/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './context/ToastContext';
import { AMGMSProvider, useAMGMS } from './context/AMGMSContext';
import { LoginScreen } from './components/LoginScreen';
import { BrowserHandoffScreen } from './components/BrowserHandoffScreen';
import { AppShell } from './components/AppShell';
import { getIncomingHandoffParams } from './lib/authHandoff';
import { DashboardPage } from './pages/DashboardPage';
import { ProductsPage } from './pages/ProductsPage';
import { StockPage } from './pages/StockPage';
import { SalesPage } from './pages/SalesPage';
import { SalesListPage } from './pages/SalesListPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { CustomersPage } from './pages/CustomersPage';
import { DuesPage } from './pages/DuesPage';
import { ServicesPage } from './pages/ServicesPage';
import { ProfitLossPage } from './pages/ProfitLossPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { NotebookPage } from './pages/NotebookPage';
import { ReportsPage } from './pages/ReportsPage';
import { ThreeMonthReportPage } from './pages/ThreeMonthReportPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { BackupPage } from './pages/BackupPage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminPage } from './pages/AdminPage';

function MainRouter() {
  const {
    authReady,
    userAccount,
    pendingAccessEmail,
    loginError,
    unauthorizedDomainHost,
    loginLoading,
    handleLogin,
    handleLogout,
    theme,
    toggleTheme,
    activePage,
  } = useAMGMS();

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 gap-3">
        <div className="w-10 h-10 rounded-full border-4 border-blue-600 border-t-transparent animate-spin" />
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">AMGMS লোড হচ্ছে...</p>
      </div>
    );
  }

  if (!userAccount) {
    return (
      <LoginScreen
        loading={loginLoading}
        error={loginError}
        unauthorizedDomainHost={unauthorizedDomainHost}
        onLogin={handleLogin}
        theme={theme}
        onToggleTheme={toggleTheme}
        pendingAccessEmail={pendingAccessEmail}
        onLogout={handleLogout}
      />
    );
  }

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage />;
      case 'products':
        return <ProductsPage />;
      case 'stock':
        return <StockPage />;
      case 'sales':
        return <SalesPage />;
      case 'sales_list':
        return <SalesListPage />;
      case 'purchases':
        return <PurchasesPage />;
      case 'customers':
        return <CustomersPage />;
      case 'dues':
        return <DuesPage />;
      case 'services':
        return <ServicesPage />;
      case 'profit_loss':
        return <ProfitLossPage />;
      case 'expenses':
        return <ExpensesPage />;
      case 'employees':
        return <EmployeesPage />;
      case 'notebook':
        return <NotebookPage />;
      case 'reports':
        return <ReportsPage />;
      case 'three_month_report':
        return <ThreeMonthReportPage />;
      case 'notifications':
        return <NotificationsPage />;
      case 'backup':
        return <BackupPage />;
      case 'settings':
        return <SettingsPage />;
      case 'admin':
        return <AdminPage />;
      default:
        return <DashboardPage />;
    }
  };

  return <AppShell>{renderPage()}</AppShell>;
}

export default function App() {
  const [handoffParams, setHandoffParams] = useState(() => getIncomingHandoffParams());

  return (
    <ErrorBoundary>
      <ToastProvider>
        {handoffParams ? (
          <BrowserHandoffScreen
            sessionId={handoffParams.sessionId}
            pubKey={handoffParams.pubKey}
            onContinueInBrowser={() => setHandoffParams(null)}
          />
        ) : (
          <AMGMSProvider>
            <MainRouter />
          </AMGMSProvider>
        )}
      </ToastProvider>
    </ErrorBoundary>
  );
}
