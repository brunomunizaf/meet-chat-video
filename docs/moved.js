"use strict";

// The site moved from GitHub Pages; old links keep working.
if (location.hostname === "brunomunizaf.github.io") {
  const page = location.pathname.split("/").pop();
  location.replace(`https://meet-chat-video.vercel.app/${page}${location.hash}`);
}
