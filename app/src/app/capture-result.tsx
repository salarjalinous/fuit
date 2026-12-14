import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FieldNoteSheet } from '@/components/capture/field-note-sheet';
import { ResultView, type ResultState } from '@/components/capture/result-view';
import { getAnalytics } from '@/lib/analytics';
import { useProfile } from '@/lib/auth/profile';
import { captureAttester } from '@/lib/capture/attest-native';
import { CaptureError, submitCapture } from '@/lib/capture/client';
import { DEMO_RESULTS } from '@/lib/capture/demo';
import { takePendingCapture } from '@/lib/capture/handoff';
import { type FieldNote, saveFieldNote } from '@/lib/capture/notes';
import { enqueueCapture, flushCaptureQueue, sessionUserId, setQueuedNote } from '@/lib/capture/queue';
import { getSupabase } from '@/lib/supabase';

/**
 * Uploads the capture, shows the result and stamp, then offers a field note.
 * With no connection the capture is queued on the phone and sent later.
 */
export default function CaptureResultScreen() {
  const params = useLocalSearchParams<{ demo?: string; uri?: string }>();
  // The photo arrives in memory from the camera; route params never carry a capture.
  const [pending] = useState(() => takePendingCapture());
  const demo = __DEV__ && params.demo ? DEMO_RESULTS[params.demo] : undefined;
  const [state, setState] = useState<ResultState>(demo ? { kind: 'done', result: demo } : { kind: 'verifying' });
  const [noteOpen, setNoteOpen] = useState(params.demo === 'note');
  const [saving, setSaving] = useState(false);
  const { profile } = useProfile();
  // Read inside run() without re-running the upload when the profile loads.
  const userId = useRef<string | null>(null);
  useEffect(() => {
    userId.current = profile?.id ?? null;
  }, [profile?.id]);
  const queued = useRef<Promise<string | null> | null>(null);

  const run = useCallback(async (): Promise<ResultState> => {
    if (!pending) return { kind: 'error', message: 'No photo to check. Open the camera again.', offline: false };
    try {
      const result = await submitCapture(pending.uri, pending.signals, captureAttester(pending.uri, pending.nonce));
      getAnalytics()?.capture('capture_result', {
        status: result.status,
        score_bucket: Math.floor(result.score * 10) / 10,
        reason: result.reasons[0] ?? null,
        venue_id: result.place?.venue_id ?? null,
      });
      // We are online: send anything still waiting from earlier.
      void flushCaptureQueue();
      return { kind: 'done', result };
    } catch (e) {
      const err = e instanceof CaptureError ? e : new CaptureError('Something went wrong.');
      if (err.offline) {
        // Queue once, even if this runs again.
        queued.current ??= (async () => {
          const uid = userId.current ?? (await sessionUserId());
          return uid ? (await enqueueCapture(pending, uid)).id : null;
        })().catch(() => null);
        const id = await queued.current;
        if (id) return { kind: 'queued', id };
      }
      return { kind: 'error', message: err.message, offline: err.offline };
    }
  }, [pending]);

  const apply = useCallback((next: ResultState) => {
    setState(next);
    if ((next.kind === 'done' && next.result.status !== 'rejected') || next.kind === 'queued') setNoteOpen(true);
  }, []);

  useEffect(() => {
    if (demo) return;
    let alive = true;
    run().then((next) => alive && apply(next));
    return () => {
      alive = false;
    };
  }, [demo, run, apply]);

  const done = () => router.dismissAll();
  const retry = () => {
    if (state.kind !== 'error') return router.replace('/camera');
    setState({ kind: 'verifying' });
    run().then(apply);
  };

  async function save(note: FieldNote) {
    if (state.kind === 'queued') {
      // Kept with the queued capture; saved after upload, discarded if it is rejected.
      setSaving(true);
      try {
        await setQueuedNote(state.id, note);
      } finally {
        setSaving(false);
        setNoteOpen(false);
      }
      return;
    }
    if (state.kind !== 'done' || demo) return setNoteOpen(false);
    setSaving(true);
    try {
      const user = (await getSupabase()?.auth.getUser())?.data.user;
      if (user) await saveFieldNote(state.result.capture_id, user.id, note);
      getAnalytics()?.capture('field_note_saved', {
        reaction: note.reaction,
        feeling_count: note.feelings.length,
        has_text: note.body.length > 0,
      });
    } finally {
      setSaving(false);
      setNoteOpen(false);
    }
  }

  const canNote = (state.kind === 'done' && state.result.status !== 'rejected') || state.kind === 'queued';
  const showNote = noteOpen && canNote;
  // The sensitivity of a queued capture is unknown until upload; a sensitive result keeps only the text.
  const sensitive = state.kind === 'done' && state.result.sensitive;
  return (
    <View style={styles.fill}>
      <ResultView
        state={state}
        photoUri={pending?.uri ?? (demo ? (params.uri ?? null) : null)}
        username={demo ? 'salar' : (profile?.username ?? null)}
        onDone={done}
        onRetry={retry}
        onNote={canNote && !noteOpen ? () => setNoteOpen(true) : undefined}
      />
      {showNote ? (
        <View style={styles.sheet}>
          <FieldNoteSheet sensitive={sensitive} saving={saving} onSave={save} onSkip={() => setNoteOpen(false)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
