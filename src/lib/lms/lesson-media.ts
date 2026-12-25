/**
 * Watch-and-listen media for a lesson: a short video and a spoken version of the lesson.
 *
 *   { "kind": "lesson-media", "label": "…",
 *     "video": { "src", "poster", "captions", "durationSeconds" },
 *     "audio": { "src", "durationSeconds", "transcript": [{ "start": 0, "text": "…" }] } }
 */

export interface LessonMediaVideo {
  src: string;
  poster: string;
  /** WebVTT captions. Required: a learner must be able to follow the video with the sound off. */
  captions: string;
  durationSeconds: number;
}

export interface LessonMediaParagraph {
  /** Seconds into the audio at which this paragraph starts. */
  start: number;
  text: string;
}

export interface LessonMediaAudio {
  src: string;
  durationSeconds: number;
  transcript: LessonMediaParagraph[];
}

export interface LessonMediaResource {
  kind: 'lesson-media';
  label: string;
  /** Never set. Declared so the union stays compatible with `{ url?: string }` consumers. */
  url?: undefined;
  video: LessonMediaVideo;
  audio: LessonMediaAudio;
}

/** Media is self-hosted, so only same-site absolute paths are accepted. */
function sitePath(value: unknown): string | null {
  return typeof value === 'string' && /^\/(?!\/)/.test(value) ? value : null;
}

function positive(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/** Returns null unless the video, its poster and captions, and the audio transcript are all present. */
export function parseLessonMedia(raw: unknown): LessonMediaResource | null {
  if (!raw || typeof raw !== 'object') return null;
  const { label, video, audio } = raw as Record<string, unknown>;
  if (!video || typeof video !== 'object' || !audio || typeof audio !== 'object') return null;
  const v = video as Record<string, unknown>;
  const a = audio as Record<string, unknown>;

  const videoSrc = sitePath(v.src);
  const poster = sitePath(v.poster);
  const captions = sitePath(v.captions);
  const videoSeconds = positive(v.durationSeconds);
  const audioSrc = sitePath(a.src);
  const audioSeconds = positive(a.durationSeconds);
  if (!videoSrc || !poster || !captions || !videoSeconds || !audioSrc || !audioSeconds) return null;

  const transcript = Array.isArray(a.transcript)
    ? a.transcript.filter(
        (p): p is LessonMediaParagraph =>
          Boolean(p) &&
          typeof p === 'object' &&
          typeof (p as LessonMediaParagraph).start === 'number' &&
          typeof (p as LessonMediaParagraph).text === 'string' &&
          Boolean((p as LessonMediaParagraph).text.trim())
      )
    : [];
  if (transcript.length === 0) return null;

  return {
    kind: 'lesson-media',
    label: typeof label === 'string' && label.trim() ? label : 'Watch or listen',
    video: { src: videoSrc, poster, captions, durationSeconds: videoSeconds },
    audio: { src: audioSrc, durationSeconds: audioSeconds, transcript },
  };
}

/** Index of the paragraph being spoken at `seconds`. */
export function activeParagraphIndex(
  transcript: readonly LessonMediaParagraph[],
  seconds: number
): number {
  let active = 0;
  for (let i = 0; i < transcript.length; i += 1) {
    if (transcript[i]!.start <= seconds + 0.05) active = i;
  }
  return active;
}

export function formatMediaTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
