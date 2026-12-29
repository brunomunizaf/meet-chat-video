import shutil
import subprocess
from pathlib import Path

import pytest
from PIL import Image, ImageFont

from meet_chat_video.cli import build_parser, probe, run
from meet_chat_video.panel import change_times, find_font, format_time, wrap
from meet_chat_video.sbv import Message, parse_sbv

CHAT = Path(__file__).parent / "fixtures" / "chat.sbv"


def test_parse():
    assert parse_sbv(CHAT.read_text(encoding="utf-8")) == [
        Message(1.0, "Ana Example", "Olá: tudo bem?"),
        Message(3.5, "Béla Példa", "árvíztűrő\n\nsecond paragraph"),
    ]


def test_parse_bom_crlf_and_hours():
    content = "\ufeff01:02:03.004,01:02:06.004\r\nAna: oi\r\n"
    assert parse_sbv(content) == [Message(3723.004, "Ana", "oi")]


def test_change_times():
    assert change_times([Message(1, "", "a"), Message(3, "", "b")], 5) == [0, 1, 3, 6, 8]


def test_format_time():
    assert [format_time(65), format_time(3723)] == ["01:05", "1:02:03"]


def test_wrap_breaks_long_links():
    font = ImageFont.truetype(find_font(), 20)
    link = "https://example.com/" + "x" * 100
    lines = wrap(f"see {link}", font, 200)
    assert "".join(lines[1:]) == link
    assert all(font.getlength(line) <= 200 for line in lines)


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="needs ffmpeg")
@pytest.mark.parametrize("start", [0, 2])
def test_messages_appear_on_time(tmp_path, start):
    video, output = tmp_path / "in.mp4", tmp_path / "out.mp4"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=red:s=640x360:r=24:d=6",
         "-f", "lavfi", "-i", "sine=d=6", "-c:a", "aac", str(video)], check=True)
    run(build_parser().parse_args([str(video), str(CHAT), "-o", str(output),
                                   "--start", str(start)]))
    assert sorted(path.name for path in tmp_path.iterdir()) == ["in.mp4", "out.mp4"]
    assert probe(output)[:2] == (832, 360)
    assert probe(output)[2] == pytest.approx(6 - start, abs=0.1)

    subprocess.run(["ffmpeg", "-v", "error", "-i", str(output), str(tmp_path / "%03d.png")],
                   check=True)

    def panel(time):
        frame = tmp_path / f"{round((time - start) * 24) + 1:03}.png"
        return Image.open(frame).convert("L").crop((640, 0, 832, 360))

    def difference(a, b):
        return sum(abs(x - y) for x, y in zip(panel(a).tobytes(), panel(b).tobytes())) / 69120

    # The second message (3.5s) must show up within two frames of its timestamp.
    assert difference(3.0, 3.5 - 2 / 24) < 1
    assert difference(3.0, 3.5 + 2 / 24) > 2
    if start == 0:
        assert max(panel(0.9).tobytes()) < 60
        assert max(panel(1.1).tobytes()) > 150


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="needs ffmpeg")
def test_failure_keeps_the_existing_output(tmp_path):
    video, output = tmp_path / "in.mp4", tmp_path / "out.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=red:s=640x360:d=1",
                    str(video)], check=True)
    output.write_text("previous")
    with pytest.raises(subprocess.CalledProcessError):
        run(build_parser().parse_args([str(video), str(CHAT), "-o", str(output), "-y",
                                       "--encoder", "nonexistent"]))
    assert output.read_text() == "previous"
    assert sorted(path.name for path in tmp_path.iterdir()) == ["in.mp4", "out.mp4"]
