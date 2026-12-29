"""Parser for the .sbv chat transcript that Google Meet saves."""

import re
from dataclasses import dataclass

_TIME = r"(\d+):(\d{2}):(\d{2})\.(\d{3})"
_CUE = re.compile(rf"^{_TIME},{_TIME}$")


@dataclass(frozen=True)
class Message:
    start: float  # seconds from the start of the recording
    author: str
    text: str


def parse_sbv(content: str) -> list[Message]:
    # Split on cue lines, not blank lines: a message may contain blank lines.
    cues: list[tuple[float, list[str]]] = []
    for line in content.lstrip("\ufeff").splitlines():
        match = _CUE.match(line.strip())
        if match:
            h, m, s, ms = map(int, match.groups()[:4])
            cues.append((h * 3600 + m * 60 + s + ms / 1000, []))
        elif cues:
            cues[-1][1].append(line)

    messages = []
    for start, lines in cues:
        body = "\n".join(lines).strip()
        if not body:
            continue
        first_line = body.split("\n", 1)[0]
        if ": " in first_line:
            author, text = body.split(": ", 1)
        else:
            author, text = "", body
        messages.append(Message(start, author.strip(), text.strip()))
    return sorted(messages, key=lambda message: message.start)
