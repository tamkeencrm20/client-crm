/**
 * The Firebase web configuration.
 *
 * Checked in on purpose. Every value here is public: Firebase ships this
 * exact object inside the browser bundle by design, and a web API key
 * identifies the project to Google rather than authorising anything. What
 * guards the project is the service account, which lives only in the
 * server's FIREBASE_SERVICE_ACCOUNT and never comes near this repository.
 *
 * Keeping it in source rather than in five deployment variables removes a
 * failure that gives no sign of itself: a build where they were forgotten
 * looks completely normal and silently never notifies anyone. Each can still
 * be overridden by an environment variable for a second Firebase project.
 */
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyAv31Papm7o4pz0ebEyc2WnTowH3NWjP00',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'tamkeen-crm.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'tamkeen-crm',
  messagingSenderId: import.meta.env.VITE_FIREBASE_SENDER_ID || '691780332545',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:691780332545:web:2a483cfa2ff8d3585ea400',
};

/**
 * The public half of the VAPID pair, which is what lets a push service
 * verify that a message really came from this project. The private half
 * stays inside Firebase and is never issued to anyone.
 */
export const vapidKey =
  import.meta.env.VITE_FIREBASE_VAPID_KEY ||
  'BF8e-UGZNYTTvpotjNWyvHPGtgbsk49SgS24y17OO-mc2aLjlyD6rp2njPq4SL5-7wE9NkFzHzhBnvfh395pjCE';
