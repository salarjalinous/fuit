import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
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
import { getSupabase } from '@/lib/supabase';

/** Uploads the capture, shows the result and stamp, then offers a field note. */
export default function CaptureResultScreen() {
  const params = useLocalSearchParams<{ demo?: string; uri?: string }>();
  // The photo arrives in memory from the camera; route params never carry a capture.
  const [pending] = useState(() => takePendingCapture());
  const demo = __DEV__ && params.demo ? DEMO_RESULTS[params.demo] : undefined;
  const [state, setState] = useState<ResultState>(demo ? { kind: 'done', result: demo } : { kind: 'verifying' });
  const [noteOpen, setNoteOpen] = useState(params.demo === 'note');
  const [saving, setSaving] = useState(false);
  const { profile } = useProfile();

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
      return { kind: 'done', result };
    } catch (e) {
      const err = e instanceof CaptureError ? e : new CaptureError('Something went wrong.');
      return { kind: 'error', message: err.message, offline: err.offline };
    }
  }, [pending]);

  const apply = useCallback((next: ResultState) => {
    setState(next);
    if (next.kind === 'done' && next.result.status !== 'rejected') setNoteOpen(true);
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

  const showNote = noteOpen && state.kind === 'done' && state.result.status !== 'rejected';
  return (
    <View style={styles.fill}>
      <ResultView
        state={state}
        photoUri={pending?.uri ?? (demo ? (params.uri ?? null) : null)}
        username={demo ? 'salar' : (profile?.username ?? null)}
        onDone={done}
        onRetry={retry}
        onNote={state.kind === 'done' && !noteOpen ? () => setNoteOpen(true) : undefined}
      />
      {showNote ? (
        <View style={styles.sheet}>
          <FieldNoteSheet sensitive={state.result.sensitive} saving={saving} onSave={save} onSkip={() => setNoteOpen(false)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
