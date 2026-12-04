import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './i18n/index.js';
import './index.css';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { LocaleProvider } from './context/LocaleContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { registerServiceWorker } from './lib/registerServiceWorker.js';
import { offerUpdate } from './lib/swUpdate.js';
import UpdateBanner from './components/layout/UpdateBanner.jsx';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // 401s are handled by the axios interceptor; retrying them here would
      // just multiply refresh attempts.
      retry: (failureCount, error) => error?.response?.status !== 401 && failureCount < 2,
    },
  },
});

// Registered before the first render rather than inside a component: the
// worker is what makes the app installable and able to receive push, and
// tying it to a component's lifecycle would mean it comes and goes with
// whatever happens to be mounted.
registerServiceWorker(offerUpdate);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <App />
            </BrowserRouter>
            <UpdateBanner />
          </AuthProvider>
        </ToastProvider>
      </LocaleProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
