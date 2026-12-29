# Meet chat player

Watch a Google Meet recording with its chat, in sync.

Meet leaves the chat out of recordings and saves it as a separate `.sbv` file.
This project puts the two back together: each message shows up at the moment it
was sent.

**[Open the player](https://meet-chat-video.vercel.app)** · nothing to install

![A recording playing with the chat over it and the current message highlighted](images/player.png)

## Features

- **Synced chat.** The current message is highlighted, and clicking any message
  jumps to that moment.
- **Out of the way.** While you watch, the controls and chat history fade out and
  only new messages pop up. The chat stays visible in full screen.
- **Chat timeline.** Marks on the progress bar show when messages were sent.
- **Files from your device or Google Drive.** Drive recordings, including those in
  shared drives, play without downloading the whole file first.
- **Nine languages.** English, Portuguese, Spanish, French, German, Italian,
  Hungarian, Japanese and Chinese.
- **Shareable video.** A [command-line tool](#export-a-video) makes an MP4 with the
  chat built in.

## How to use it

1. Open the [player](https://meet-chat-video.vercel.app).
2. Choose the recording and its chat, or drop both files on the page.
3. Press play.

![Start screen with one card for the recording and one for the chat](images/start.png)

| Key | Action |
|---|---|
| `Space` | Play or pause |
| `←` `→` | Back or forward 5 seconds |
| `C` | Show or hide the chat history |
| `F` | Full screen |
| `M` | Mute |

## Privacy

Your files are never sent to us. Files from your device stay in your browser, and
files from Google Drive go straight from Google to your browser. The app only gets
access to the Drive files you choose. Read the
[privacy policy](https://meet-chat-video.vercel.app/privacy.html).

## Export a video

The command-line tool adds the chat as a side panel, without covering the video.
You need Python 3.10+ and [ffmpeg](https://ffmpeg.org).

```sh
git clone https://github.com/brunomunizaf/meet-chat-video.git
cd meet-chat-video
pip install .
meet-chat-video recording.mp4 chat.sbv
```

This writes `recording - chat.mp4` next to the original, which is left untouched.
To try an excerpt first, with times in seconds:

```sh
meet-chat-video recording.mp4 chat.sbv --start 430 --duration 60 -o preview.mp4
```

| Option | What it does |
|---|---|
| `--offset 2.5` | Shows the chat later, or earlier if negative |
| `--panel-width`, `--font-size` | Panel size, in pixels |
| `--font path.ttf` | Font for scripts the default one lacks |
| `--highlight 5` | Seconds a new message stays highlighted |
| `--encoder h264_videotoolbox` | Hardware encoding on a Mac |

Emoji may show up as empty boxes in exported videos, because the text is drawn
with a single font.

## Development

The player is plain HTML, CSS and JavaScript in `docs/`, with no build step:

```sh
python3 -m http.server 8801 --directory docs
```

Run the tests:

```sh
uv run pytest
node --test tests/*.test.js
```

To add a language, translate the strings in `docs/strings.js` and add a flag to
`docs/flags/`.

Google Drive needs a Google API key with access to the Picker API. On Vercel, set
it as the `GOOGLE_API_KEY` environment variable. Locally, create `docs/config.js`,
which Git ignores:

```js
globalThis.GOOGLE_API_KEY = "your key";
```

Browsers receive this key, so restrict it to your site and to the Picker API in
Google Cloud. If you host your own copy, also replace `clientId` and `appId` in
`docs/drive.js` with yours.

## Support

If this is useful to you, you can [buy me a coffee](https://www.buymeacoffee.com/bmnzaf).

## License

[MIT](LICENSE)
