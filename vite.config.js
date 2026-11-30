import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),

    /**
     * Makes the site installable and able to receive push.
     *
     * The sales team works from phones between appointments, and a lead that
     * arrives while the browser is closed is a lead nobody calls. Installed,
     * the CRM gets a home-screen icon, opens without browser chrome, and can
     * raise a notification the way an app does — at no cost and with no store
     * to clear.
     */
    VitePWA({
      registerType: 'prompt',

      /*
       * injectManifest, not the default generateSW.
       *
       * Firebase messaging needs its own code inside the worker, and a
       * second worker file cannot coexist at the same scope — registering
       * one replaces the other, so the app would silently lose either its
       * caching or its notifications. src/sw.js does both jobs, and being
       * bundled by Vite it can import the Firebase config directly.
       */
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      includeAssets: ['favicon.ico', 'favicon-32.png', 'favicon-16.png', 'apple-touch-icon.png'],

      manifest: {
        name: 'نظام تمكين لإدارة العملاء',
        short_name: 'تمكين CRM',
        description: 'متابعة وإدارة العملاء المحتملين — مركز تمكين للتدريب',
        lang: 'ar',
        dir: 'rtl',
        // The working language is Arabic, so the install prompt, the task
        // switcher and the home-screen label all read right-to-left.
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#ffffff',
        theme_color: '#006473',
        categories: ['business', 'productivity'],
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          // Android crops an icon to whatever shape the launcher uses. The
          // maskable pair keeps the mark inside the safe circle so the
          // launcher trims padding instead of the logo.
          { src: '/icon-192-maskable.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },

      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // The charts chunk alone is over the default 2 MB ceiling.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },

      devOptions: {
        /*
         * Off in development.
         *
         * The dev worker takes control of the page and then fails every
         * request to the API, which in development runs on a different port
         * — so signing in works, the next page load finds no session, and
         * the app bounces back to the login screen with nothing in the
         * console that names the cause. An hour disappears into that.
         *
         * The worker is production behaviour and belongs in a production
         * test: `npm run build && npm run preview` serves the real thing,
         * with the real caching and the real push handler.
         */
        enabled: false,
        type: 'module',
      },
    }),
  ],

  build: {
    rollupOptions: {
      output: {
        // Recharts is heavy and only the dashboard needs it; splitting keeps
        // the first paint on every other page small.
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          data: ['@tanstack/react-query', 'axios', 'socket.io-client'],
          intl: ['i18next', 'react-i18next', 'dayjs'],
        },
      },
    },
  },

  server: {
    port: 5173,
    // Everything under /api and the socket goes to the Express server, so the
    // browser sees a single origin in development and CORS never comes up.
    proxy: {
      '/api': { target: 'http://localhost:5000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:5000', ws: true },
    },
  },
});
