"""Unit tests for the smart paragraph and sentence chunker."""

from app.services.translation.chunker import chunk_text


def test_short_text_single_chunk():
    segments = chunk_text("Hello, how are you?", max_chunk_chars=500)
    assert len(segments) == 1
    assert segments[0].text == "Hello, how are you?"
    assert segments[0].translatable is True


def test_preserves_paragraph_breaks_when_packed():
    text = "First paragraph.\n\nSecond paragraph."
    segments = chunk_text(text, max_chunk_chars=500)
    assert len(segments) == 1
    assert segments[0].text == "First paragraph.\n\nSecond paragraph."
    assert segments[0].translatable is True


def test_splits_multiple_paragraphs_across_chunks_preserving_newlines():
    p1 = "A" * 60 + "."
    p2 = "B" * 60 + "."
    text = f"{p1}\n\n{p2}"
    segments = chunk_text(text, max_chunk_chars=80)
    reconstructed = "".join(s.text for s in segments)
    assert reconstructed == text
    translatable = [s for s in segments if s.translatable]
    assert len(translatable) == 2
    assert any(not s.translatable and s.text == "\n\n" for s in segments)


def test_splits_long_single_paragraph_by_sentences():
    text = (
        "Sentence one is moderately long and clear. "
        "Sentence two continues the thought nicely! "
        "Sentence three finishes the paragraph?"
    )
    segments = chunk_text(text, max_chunk_chars=65)
    translatable = [s for s in segments if s.translatable]
    assert len(translatable) >= 2
    assert all(len(s.text) <= 65 for s in translatable)
    assert "".join(s.text for s in segments) == text


def test_whitespace_only_not_translatable():
    segments = chunk_text("   \n\n  ", max_chunk_chars=100)
    assert all(not s.translatable for s in segments)
