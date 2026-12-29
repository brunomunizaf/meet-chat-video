import argparse
import json
import subprocess
import sys
import tempfile
from dataclasses import replace
from pathlib import Path

from .panel import Panel, change_times, find_font
from .sbv import parse_sbv


def probe(video: Path) -> tuple[int, int, float]:
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
         "stream=width,height:format=duration", "-of", "json", str(video)],
        check=True, capture_output=True, text=True,
    )
    data = json.loads(result.stdout)
    stream = data["streams"][0]
    return stream["width"], stream["height"], float(data["format"]["duration"])


def write_panels(panel, messages, highlight, start, end, folder: Path) -> Path:
    """Render every panel state in [start, end) and return an ffmpeg concat list."""
    changes = [t for t in change_times(messages, highlight) if start < t < end]
    times = [start, *changes, end]
    entries = ["ffconcat version 1.0"]
    for index, (time, following) in enumerate(zip(times, times[1:])):
        name = f"{index:06}.png"
        panel.draw(messages, time, highlight).save(folder / name, compress_level=1)
        entries += [f"file {name}", "option framerate 1000", f"duration {following - time:.3f}"]
    playlist = folder / "panels.ffconcat"
    playlist.write_text("\n".join(entries) + "\n")
    return playlist


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="meet-chat-video",
        description="Add the Google Meet chat to its recording, in sync, as a side panel.",
    )
    parser.add_argument("video", type=Path, help="Meet recording")
    parser.add_argument("chat", type=Path, help="Meet chat transcript (.sbv)")
    parser.add_argument("-o", "--output", type=Path, help="default: '<video> - chat.mp4'")
    parser.add_argument("--offset", type=float, default=0, help="seconds to shift the chat by")
    parser.add_argument("--start", type=float, default=0, help="start of the excerpt, in seconds")
    parser.add_argument("--duration", type=float, help="length of the excerpt, in seconds")
    parser.add_argument("--panel-width", type=int, help="pixels (default: 30%% of the video)")
    parser.add_argument("--font", help="path to a .ttf/.otf/.ttc font")
    parser.add_argument("--font-size", type=int, help="pixels (default: scales with the video)")
    parser.add_argument("--highlight", type=float, default=5, help="seconds a new message is lit")
    parser.add_argument("--encoder", default="libx264", help="ffmpeg video encoder")
    parser.add_argument("--bitrate", help="video bitrate, e.g. 2500k (default for x264: CRF 21)")
    parser.add_argument("-y", "--overwrite", action="store_true")
    return parser


def run(args) -> Path:
    output = args.output or args.video.with_name(f"{args.video.stem} - chat.mp4")
    if output.resolve() == args.video.resolve():
        raise ValueError("The output would replace the input video")
    if output.exists() and not args.overwrite:
        raise ValueError(f"{output} already exists; use -y to replace it")

    messages = parse_sbv(args.chat.read_text(encoding="utf-8"))
    if not messages:
        raise ValueError(f"No messages found in {args.chat}")
    messages = [replace(m, start=m.start + args.offset) for m in messages]

    width, height, total = probe(args.video)
    end = min(total, args.start + args.duration) if args.duration else total
    if not 0 <= args.start < end:
        raise ValueError(f"--start must be between 0 and {total:.0f}")
    outside = sum(not 0 <= m.start < total for m in messages)
    if outside:
        print(f"Warning: {outside} message(s) fall outside the video", file=sys.stderr)

    panel_width = args.panel_width or round(width * 0.3)
    panel_width += (width + panel_width) % 2  # H.264 needs even dimensions
    font_size = args.font_size or max(12, round(height / 30))
    panel = Panel(panel_width, height, args.font or find_font(), font_size)

    if args.bitrate:
        quality = ["-b:v", args.bitrate]
    elif args.encoder == "libx264":
        quality = ["-crf", "21", "-preset", "veryfast"]
    else:
        quality = ["-b:v", "2500k"]

    # An unfinished MP4 can't be opened, so it only gets its final name once complete.
    partial = output.with_name(f"{output.stem}.partial{output.suffix}")
    try:
        with tempfile.TemporaryDirectory() as folder:
            playlist = write_panels(
                panel, messages, args.highlight, args.start, end, Path(folder)
            )
            subprocess.run(
                ["ffmpeg", "-v", "error", "-stats", "-y",
                 "-ss", str(args.start), "-t", str(end - args.start), "-i", str(args.video),
                 "-f", "concat", "-safe", "0", "-i", str(playlist),
                 "-filter_complex",
                 f"[0:v]pad={width + panel_width}:{height + height % 2}:0:0[video];"
                 f"[video][1:v]overlay={width}:0:eof_action=repeat,format=yuv420p[out]",
                 "-map", "[out]", "-map", "0:a?", "-c:v", args.encoder, *quality,
                 "-c:a", "copy", "-movflags", "+faststart", str(partial)],
                check=True,
            )
        partial.replace(output)
    finally:
        partial.unlink(missing_ok=True)
    return output


def main() -> None:
    args = build_parser().parse_args()
    try:
        print(run(args))
    except FileNotFoundError as error:
        missing = error.filename in ("ffmpeg", "ffprobe")
        sys.exit("ffmpeg is required: https://ffmpeg.org" if missing else f"Error: {error}")
    except subprocess.CalledProcessError as error:
        sys.exit(f"{error.cmd[0]} failed. {error.stderr or ''}".strip())
    except (ValueError, OSError) as error:
        sys.exit(f"Error: {error}")
