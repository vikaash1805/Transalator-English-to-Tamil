"""Utilities for splitting long texts into translation-safe chunks."""

from dataclasses import dataclass
import re

SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?।])\s+")
CLAUSE_SPLIT_RE = re.compile(r"(?<=[,;:])\s+")
WHITESPACE_SPLIT_RE = re.compile(r"\s+")


@dataclass(frozen=True)
class TextSegment:
    """Represents a text segment and whether it should be sent for translation."""

    text: str
    translatable: bool


def _split_oversized_paragraph(paragraph: str, max_chars: int) -> list[TextSegment]:
    """Split a single paragraph exceeding max_chars along natural boundaries."""
    if len(paragraph) <= max_chars:
        return [TextSegment(text=paragraph, translatable=bool(paragraph.strip()))]

    segments: list[TextSegment] = []

    def emit_with_regex(chunk: str, patterns: list[re.Pattern[str]]) -> None:
        if len(chunk) <= max_chars:
            segments.append(TextSegment(text=chunk, translatable=bool(chunk.strip())))
            return

        if not patterns:
            for idx in range(0, len(chunk), max_chars):
                part = chunk[idx : idx + max_chars]
                segments.append(TextSegment(text=part, translatable=bool(part.strip())))
            return

        pattern = patterns[0]
        parts = [p for p in pattern.split(chunk) if p]
        if len(parts) <= 1:
            emit_with_regex(chunk, patterns[1:])
            return

        for idx, part in enumerate(parts):
            if idx > 0:
                segments.append(TextSegment(text=" ", translatable=False))
            emit_with_regex(part, patterns[1:])

    emit_with_regex(paragraph, [SENTENCE_SPLIT_RE, CLAUSE_SPLIT_RE, WHITESPACE_SPLIT_RE])
    return segments


def chunk_text(text: str, max_chunk_chars: int) -> list[TextSegment]:
    """Split text into paragraph/sentence-aware segments bounded by max_chunk_chars.

    Preserves leading/trailing whitespace and exact newline counts between paragraphs
    while packing consecutive paragraphs up to max_chunk_chars to minimize API calls
    and retain surrounding context.
    """
    if max_chunk_chars < 1:
        raise ValueError("max_chunk_chars must be positive")

    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    if not normalized.strip():
        return [TextSegment(text=normalized, translatable=False)]

    # Fast path when the entire normalized input fits in one request
    if len(normalized) <= max_chunk_chars and normalized == normalized.strip():
        return [TextSegment(text=normalized, translatable=True)]

    raw_parts = re.split(r"(\n+)", normalized)
    atomic: list[TextSegment] = []

    for part in raw_parts:
        if not part:
            continue
        if not part.strip():
            atomic.append(TextSegment(text=part, translatable=False))
            continue

        # Preserve leading/trailing spaces inside a paragraph without sending them
        leading_len = len(part) - len(part.lstrip())
        trailing_len = len(part) - len(part.rstrip())
        if leading_len:
            atomic.append(TextSegment(text=part[:leading_len], translatable=False))
        core = part[leading_len : len(part) - trailing_len if trailing_len else len(part)]
        atomic.extend(_split_oversized_paragraph(core, max_chunk_chars))
        if trailing_len:
            atomic.append(TextSegment(text=part[len(part) - trailing_len :], translatable=False))

    # Greedily pack translatable + separator + translatable sequences <= max_chunk_chars
    packed: list[TextSegment] = []
    idx = 0
    while idx < len(atomic):
        seg = atomic[idx]
        if not seg.translatable:
            packed.append(seg)
            idx += 1
            continue

        buf = seg.text
        idx += 1
        while idx + 1 < len(atomic):
            sep = atomic[idx]
            nxt = atomic[idx + 1]
            if not sep.translatable and nxt.translatable:
                candidate_len = len(buf) + len(sep.text) + len(nxt.text)
                if candidate_len <= max_chunk_chars:
                    buf = f"{buf}{sep.text}{nxt.text}"
                    idx += 2
                    continue
            break

        packed.append(TextSegment(text=buf, translatable=True))

    return packed
