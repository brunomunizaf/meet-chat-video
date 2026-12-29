"use strict";

// The client ID is public and only works from this site. The API key comes from
// config.js, which is generated on deploy. Browsers still receive it, so what
// protects it is being restricted to this site and to the Picker API.
const DRIVE = {
  clientId: "291434603157-9h2032elev0lhfi29edq8223k5gc976g.apps.googleusercontent.com",
  apiKey: globalThis.GOOGLE_API_KEY,
  appId: "291434603157",
  // Grants access only to the files picked by the user, not to the whole Drive.
  scope: "https://www.googleapis.com/auth/drive.file",
};

let driveToken = null;
let driveTokenExpires = 0;
let driveVideo = null;
let tokenClient = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => {
      script.remove();
      reject(new Error(`Could not load ${src}`));
    };
    document.head.append(script);
  });
}

/** Google's code is only loaded once the user chooses to use Drive. */
async function loadGoogle() {
  if (!globalThis.google?.accounts) await loadScript("https://accounts.google.com/gsi/client");
  if (!globalThis.gapi) await loadScript("https://apis.google.com/js/api.js");
  if (!globalThis.google?.picker) {
    await new Promise((resolve, reject) => {
      gapi.load("picker", { callback: resolve, onerror: reject });
    });
  }
}

/** Ask Google for access. Opens a popup, so it must follow a click. */
function requestToken() {
  return new Promise((resolve, reject) => {
    tokenClient ||= google.accounts.oauth2.initTokenClient({
      client_id: DRIVE.clientId,
      scope: DRIVE.scope,
      callback: () => {},
    });
    tokenClient.callback = (response) => {
      if (response.error) return reject(new Error(response.error));
      driveToken = response.access_token;
      driveTokenExpires = Date.now() + response.expires_in * 1000;
      resolve();
    };
    tokenClient.error_callback = (error) => reject(
      Object.assign(new Error(error.type), { cancelled: error.type === "popup_closed" }));
    tokenClient.requestAccessToken({ prompt: "" });
  });
}

/** Get ready to pick files, signing in only if the current access is about to end. */
async function connectDrive() {
  await loadGoogle();
  if (Date.now() > driveTokenExpires - 5 * 60 * 1000) await requestToken();
}

/** Let the user pick one file from the given views. Undefined if cancelled. */
function pickFile(locale, title, views) {
  return new Promise((resolve, reject) => {
    const { picker } = google;
    const builder = new picker.PickerBuilder()
      .setOAuthToken(driveToken)
      .setDeveloperKey(DRIVE.apiKey)
      .setAppId(DRIVE.appId)
      .setOrigin(location.origin)
      .setLocale(locale)
      .setTitle(title)
      .enableFeature(picker.Feature.SUPPORT_DRIVES)
      .setCallback((data) => {
        if (data.action === picker.Action.PICKED) resolve(data.docs[0]);
        else if (data.action === picker.Action.CANCEL) resolve();
        else if (data.action === picker.Action.ERROR) reject(new Error("Picker failed"));
      });
    for (const view of views) builder.addView(view.setMode(picker.DocsViewMode.LIST));
    builder.build().setVisible(true);
  });
}

function pickVideo(locale, title) {
  const { DocsView, ViewId } = google.picker;
  const videos = () => new DocsView(ViewId.DOCS_VIDEOS);
  return pickFile(locale, title, [
    videos().setOwnedByMe(false),
    videos().setOwnedByMe(true),
    videos().setIncludeFolders(true).setEnableDrives(true),
  ]);
}

/**
 * Chats have no file type of their own to filter by, but Meet names them after
 * the recording, so the search starts with the recording's name if it is already chosen.
 */
function pickChat(locale, title, videoName) {
  const { DocsView, ViewId } = google.picker;
  const query = (videoName || "").replace(/\.\w{2,4}$/, "");
  return pickFile(locale, title, [
    new DocsView(ViewId.DOCS).setQuery(query),
    new DocsView(ViewId.DOCS).setIncludeFolders(true).setEnableDrives(true).setQuery(query),
  ]);
}

async function driveFetch({ id, resourceKey }, query) {
  const headers = { Authorization: `Bearer ${driveToken}` };
  if (resourceKey) headers["X-Goog-Drive-Resource-Keys"] = `${id}/${resourceKey}`;
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}`;
  const response = await fetch(`${url}?supportsAllDrives=true&${query}`, { headers });
  if (!response.ok) throw new Error(`Drive answered ${response.status}`);
  return response;
}

/** Prepare a picked video for playback and return the URL to play it from. */
async function streamFromDrive(doc) {
  const response = await driveFetch(doc, "fields=size,mimeType");
  const { size, mimeType } = await response.json();
  await navigator.serviceWorker.register("sw.js");
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    await new Promise((resolve) => {
      navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true });
    });
  }
  driveVideo = { id: doc.id, resourceKey: doc.resourceKey, size: Number(size), type: mimeType };
  return `drive-stream/${encodeURIComponent(doc.id)}`;
}

/**
 * The service worker asks for the video's details here each time, because the
 * browser may restart it at any moment. `rejected` is a token Drive refused:
 * access lasts about an hour, less than many recordings.
 */
function answerServiceWorker(reconnect) {
  navigator.serviceWorker.addEventListener("message", async ({ data, ports }) => {
    if (data.rejected && data.rejected === driveToken) await reconnect();
    ports[0].postMessage({ ...driveVideo, token: driveToken });
  });
}
