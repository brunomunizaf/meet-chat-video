# meet-chat-video

Google Meet recordings leave the chat out and save it as a separate `.sbv` file.
This tool puts it back: a side panel shows each message at the moment it was
sent, without covering the video.

## Watch in the browser

Go to **https://meet-chat-video.vercel.app** and choose the recording and its chat,
from your device or from Google Drive. The chat follows the video, and clicking
a message jumps to it. There is nothing to install, and your files are never sent
to us: see the [privacy policy](https://meet-chat-video.vercel.app/privacy.html).

It also works offline by opening `docs/index.html`, without Google Drive.

The page follows the browser's language: English, Portuguese, Spanish, French, German,
Italian, Hungarian, Japanese or Chinese. The flags switch between them. To add
one, translate the strings in `docs/strings.js` and add a flag to `docs/flags`.

To get a video file you can share, use the command below.

## Install

You need Python 3.10+ and [ffmpeg](https://ffmpeg.org). From a clone of this repo:

```sh
pip install .
```

## Use

```sh
meet-chat-video recording.mp4 chat.sbv
```

This writes `recording - chat.mp4` next to the original, which is left untouched.
While it runs, the file is called `recording - chat.partial.mp4`; it can only be
opened once it is finished and renamed.

Try an excerpt first (times in seconds):

```sh
meet-chat-video recording.mp4 chat.sbv --start 430 --duration 60 -o preview.mp4
```

| Option | What it does |
|---|---|
| `--offset 2.5` | Shows the chat later (or earlier, if negative) |
| `--panel-width`, `--font-size` | Panel size, in pixels |
| `--font path.ttf` | Font for scripts the default one lacks |
| `--highlight 5` | Seconds a new message stays highlighted |
| `--encoder h264_videotoolbox` | Hardware encoding on a Mac |

## Limitations

Emoji may show up as empty boxes, because text is drawn with a single font.

## Development

```sh
uv run pytest
node --test tests/*.test.js
```

The command runs locally; recordings are never uploaded.
