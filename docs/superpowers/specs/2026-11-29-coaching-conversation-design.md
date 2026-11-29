# Design: Coaching conversation per chapter

**Date:** 2026-11-29
**Status:** Approved (approach A)

## Why

The chapter flow felt fake: like a book that drops the reader's words into blanks.
The goal is that the reader feels a real coach is listening, digging in and leading
them, step by step, to their own change.

Causes found:

1. No Gemini key is set in production or preview, so every reader got the offline
   fallback, which is string templates around the reader's words.
2. Even with AI on, each chapter was one answer and one reply. The coach's follow-up
   question could not be answered.
3. The reader screen pasted truncated quotes of the reader's words into the model
   steps, and generated chapters put quotes in headlines.
4. The prompt cast the coach as "an ancient sage with living ink" co-writing a book,
   in literary Persian.

## Goals

- Each chapter's exercise is a short conversation with the coach. The coach asks,
  the reader answers, the coach follows up (up to 3 reader replies), then wraps up
  with "what we worked out".
- The coach remembers earlier chapters and opens the next chapter by linking the
  reader's situation to the next idea.
- Nothing on screen pretends to be personal when it is not.

## Non-goals

- Check-ins across days (approach C).
- Rewriting the book's chapter lessons per reader.

## Anti-goals

- Template text that inserts the reader's words to look personal.
- Long, literary coach replies.

## Approaches considered

- **A. Short conversation per chapter (picked).** Feels like coaching, fits the
  current read → exercise structure.
- B. One answer per chapter with a better prompt. Smaller, still a questionnaire.
- C. Journey across days with check-ins. Most coach-like, much bigger build.

## Design

**Coach contract** (`src/services/coachPrompt.ts`, shared by the browser and the
Cloudflare function so there is one prompt):

- Request: book and chapter (lesson, question, hint), summaries of earlier chapters,
  this chapter's conversation so far, and the next chapter's title and idea.
- Response: `reply` (25–70 words), optional `question` (one at a time),
  `chapter_complete`, and when complete: `chapter_summary`, `answer` (the reader's
  concrete answer, condensed in their own terms) and `next_chapter_bridge`.
- Tone: warm, direct coach in plain everyday written Persian. Reflects specifics in
  its own words, asks for concrete detail (when, where, who) when an answer is vague,
  never flatters or invents facts, refers back to earlier chapters when relevant.
- The 3rd reader reply always completes the chapter.

**Stored per book** (same localStorage state object):
`chapters[chapterIndex] = { conversation, complete, offline?, summary?, bridgeToNext? }`.
The read step of chapter n shows `chapters[n-1].bridgeToNext`. On completion the chapter's `stateTargetKey` is set to
`answer`, so progress detection and the blueprint keep working. The coach no longer
writes other keys. Existing `authoredModules` stay in storage but are no longer shown.

**Reader screen:**
- Read step: the coach's bridge (from the previous chapter) appears at the top, then
  the static lesson. The pasted-quote annotations are removed.
- Coach step: a chat thread. The coach opens with the chapter question; the reader
  replies by typing or voice; starter suggestions show before the first reply.
- When the chapter completes: a "what we worked out" card and the button to the next
  chapter. Revisiting a chapter shows the saved conversation.

**No AI available:** the app says so plainly ("the coach is offline"), saves the
reader's answer and lets them continue. The template fallback is deleted.

**Builder's calls:** model stays `gemini-2.5-flash`; the browser calls the Gemini REST
API directly with a user key (dropping the `@google/genai` dependency).

## Needs the owner

Each reader brings their own Gemini key (Settings). The server does not use a shared key (changed 2026-11-29).
