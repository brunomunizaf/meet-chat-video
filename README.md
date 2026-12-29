# meet-chat-video

Google Meet recordings leave the chat out and save it as a separate `.sbv` file.
This tool puts it back: a side panel shows each message at the moment it was
sent, without covering the video.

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
```

Everything runs locally; recordings are never uploaded.
