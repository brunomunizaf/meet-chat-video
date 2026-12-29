"use strict";

// Plays a Google Drive video without downloading it first: the <video> element
// cannot send credentials, so its requests are forwarded to Drive with them.

addEventListener("install", () => skipWaiting());
addEventListener("activate", (event) => event.waitUntil(clients.claim()));

async function askPage(clientId, message) {
  const client = await clients.get(clientId);
  if (!client) throw new Error("The page is gone");
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }) => resolve(data);
    client.postMessage(message, [port2]);
  });
}

async function stream(event) {
  const range = /^bytes=(\d+)-(\d*)$/.exec(event.request.headers.get("Range") || "bytes=0-");
  let file = await askPage(event.clientId, {});
  const start = Number(range?.[1]);
  const end = Math.min(range?.[2] ? Number(range[2]) : Infinity, file.size - 1);
  if (!range || start > end) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${file.size}` } });
  }

  const request = () => {
    const headers = { Authorization: `Bearer ${file.token}`, Range: `bytes=${start}-${end}` };
    if (file.resourceKey) headers["X-Goog-Drive-Resource-Keys"] = `${file.id}/${file.resourceKey}`;
    const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}`;
    return fetch(`${url}?alt=media&supportsAllDrives=true`, { headers, signal: event.request.signal });
  };
  let response = await request();
  if (response.status === 401) {
    file = await askPage(event.clientId, { rejected: file.token });
    response = await request();
  }
  if (response.status !== 206) return new Response(null, { status: 502 });

  // Drive hides Content-Range from web pages, so it is rebuilt from the file size.
  return new Response(response.body, {
    status: 206,
    headers: {
      "Accept-Ranges": "bytes",
      "Content-Length": String(end - start + 1),
      "Content-Range": `bytes ${start}-${end}/${file.size}`,
      "Content-Type": file.type,
    },
  });
}

addEventListener("fetch", (event) => {
  const { origin, pathname } = new URL(event.request.url);
  if (origin === location.origin && pathname.includes("/drive-stream/")) {
    event.respondWith(stream(event));
  }
});
