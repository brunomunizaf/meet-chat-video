"""Draws the chat panel, one image per moment at which it changes."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from .sbv import Message

BACKGROUND = "#202124"
HIGHLIGHT = "#1f3b63"
TEXT = "#e8eaed"
MUTED = "#9aa0a6"

FONT_CANDIDATES = [
    "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "C:/Windows/Fonts/segoeui.ttf",
    "C:/Windows/Fonts/arial.ttf",
]


def find_font() -> str:
    for path in FONT_CANDIDATES:
        if Path(path).exists():
            return path
    raise FileNotFoundError("No known font found; pass one with --font")


def change_times(messages: list[Message], highlight: float) -> list[float]:
    """Times at which the panel looks different, starting at 0."""
    times = {0.0}
    for message in messages:
        times.update((message.start, message.start + highlight))
    return sorted(time for time in times if time >= 0)


def format_time(seconds: float) -> str:
    total = int(seconds)
    hours, minutes, secs = total // 3600, total // 60 % 60, total % 60
    return f"{hours}:{minutes:02}:{secs:02}" if hours else f"{minutes:02}:{secs:02}"


def wrap(text: str, font, width: float) -> list[str]:
    lines = []
    for paragraph in text.split("\n"):
        line = ""
        for word in paragraph.split():
            candidate = f"{line} {word}" if line else word
            if font.getlength(candidate) <= width:
                line = candidate
                continue
            if line:
                lines.append(line)
            # Words wider than the panel (usually links) break anywhere.
            while font.getlength(word) > width and len(word) > 1:
                cut = len(word) - 1
                while cut > 1 and font.getlength(word[:cut]) > width:
                    cut -= 1
                lines.append(word[:cut])
                word = word[cut:]
            line = word
        lines.append(line)
    return lines


class Panel:
    def __init__(self, width: int, height: int, font_path: str, font_size: int):
        self.width, self.height = width, height
        self.text_font = ImageFont.truetype(font_path, font_size)
        self.meta_font = ImageFont.truetype(font_path, max(8, round(font_size * 0.65)))
        self.padding = round(font_size * 0.7)
        self.text_line = round(font_size * 1.35)
        self.meta_line = round(font_size * 1.05)

    def draw(self, messages: list[Message], time: float, highlight: float) -> Image.Image:
        image = Image.new("RGB", (self.width, self.height), BACKGROUND)
        draw = ImageDraw.Draw(image)
        pad = self.padding
        inner = self.width - 4 * pad
        bottom = self.height - pad

        # Newest at the bottom; stop once older messages leave the panel.
        for message in reversed([m for m in messages if m.start <= time]):
            lines = wrap(message.text, self.text_font, inner)
            top = bottom - (self.meta_line + len(lines) * self.text_line + pad)
            if time < message.start + highlight:
                draw.rounded_rectangle(
                    (pad, top, self.width - pad, bottom), radius=pad, fill=HIGHLIGHT
                )
            y = top + pad // 2
            self._draw_meta(draw, message, 2 * pad, y, inner)
            y += self.meta_line
            for line in lines:
                draw.text((2 * pad, y), line, font=self.text_font, fill=TEXT)
                y += self.text_line
            bottom = top - pad // 2
            if bottom <= 0:
                break
        return image

    def _draw_meta(self, draw, message: Message, x: int, y: int, width: int) -> None:
        stamp = format_time(message.start)
        stamp_width = self.meta_font.getlength(stamp)
        author = message.author
        limit = width - stamp_width - self.padding
        if self.meta_font.getlength(author) > limit:
            while author and self.meta_font.getlength(author + "…") > limit:
                author = author[:-1]
            author += "…"
        draw.text((x, y), author, font=self.meta_font, fill=MUTED)
        draw.text((x + width - stamp_width, y), stamp, font=self.meta_font, fill=MUTED)
