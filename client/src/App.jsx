import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './routes/ProtectedRoute';

import LoginPage from './pages/auth/LoginPage';
import ForbiddenPage from './pages/auth/ForbiddenPage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import KitchenBoardPage from './pages/kitchen/KitchenBoardPage';
import WaiterDashboardPage from './pages/waiter/WaiterDashboardPage';
import CustomerMenuPage from './pages/customer/CustomerMenuPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/403" element={<ForbiddenPage />} />

            <Route element={<ProtectedRoute roles={['ADMIN']} />}>
              <Route path="/admin" element={<AdminDashboardPage />} />
            </Route>

            <Route element={<ProtectedRoute roles={['CHEF']} />}>
              <Route path="/kitchen" element={<KitchenBoardPage />} />
            </Route>

            <Route element={<ProtectedRoute roles={['WAITER']} />}>
              <Route path="/waiter" element={<WaiterDashboardPage />} />
            </Route>

            <Route element={<ProtectedRoute roles={['CUSTOMER']} />}>
              <Route path="/menu" element={<CustomerMenuPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

