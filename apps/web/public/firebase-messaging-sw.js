// Shows the daily reminder when the site is not open. Firebase's settings arrive in the address
// this file was registered with, so they live in one place (the server's environment).
importScripts("https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js");

const config = JSON.parse(new URL(self.location).searchParams.get("config") || "null");
if (config) {
  firebase.initializeApp(config);
  firebase.messaging();
}
