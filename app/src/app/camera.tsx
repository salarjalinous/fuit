import { CameraView, useCameraPermissions } from 'expo-camera';
import { SaveFormat, ImageManipulator } from 'expo-image-manipulator';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { Accelerometer, Gyroscope } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { BrandFonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useProfile } from '@/lib/auth/profile';
import { prepareAttestKey } from '@/lib/capture/attest-native';
import { CaptureError, startCaptureSession } from '@/lib/capture/client';
import { flashFired } from '@/lib/capture/exif';
import { FIX_MAX_AGE_MS, freshFix } from '@/lib/capture/fix';
import { setPendingCapture } from '@/lib/capture/handoff';
import { pushBounded, summarizeMotion } from '@/lib/capture/motion';
import type { CaptureSignals } from '@/lib/capture/types';

type Vec = { x: number; y: number; z: number };
const LONG_SIDE = 1024;

/**
 * In-app camera. No gallery path exists here or anywhere in capture: a capture
 * is only ever a photo taken in this screen (privacy rule 3). Flash is off.
 */
export default function CameraScreen() {
  const { workId } = useLocalSearchParams<{ workId?: string }>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [camPerm, requestCam] = useCameraPermissions();
  const [locPerm, requestLoc] = Location.useForegroundPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fix = useRef<Location.LocationObject | null>(null);
  const session = useRef<{ id: string; nonce: string; openedAt: number } | null>(null);
  const accel = useRef<Vec[]>([]);
  const gyro = useRef<Vec[]>([]);

  const { profile } = useProfile();
  // Captures need precise location: with iOS approximate location the geofence proves nothing.
  const precise = locPerm?.ios ? locPerm.ios.accuracy === 'full' : locPerm?.android ? locPerm.android.accuracy === 'fine' : true;
  const granted = camPerm?.granted && locPerm?.granted && precise;
  const signedIn = !!profile?.username;

  // Captures belong to an account: sign in, then pick the name for the stamp.
  useEffect(() => {
    if (profile === null) router.replace({ pathname: '/sign-in', params: { next: 'camera' } });
    else if (profile && !profile.username) router.replace({ pathname: '/choose-username', params: { next: 'camera' } });
  }, [profile]);

  useEffect(() => {
    if (!granted || !signedIn) return;
    let alive = true;
    // One-time camera session; offline captures go without one and can be pending at best.
    startCaptureSession()
      .then((s) => alive && (session.current = { id: s.session_id, nonce: s.nonce, openedAt: Date.now() }))
      .catch((e) => {
        if (alive && e instanceof CaptureError && !e.offline) setError(e.message);
      });
    // iOS App Attest: register this device's key ahead of the shutter (no-op elsewhere or once registered).
    prepareAttestKey().catch(() => {});
    const subs: { remove(): void }[] = [];
    // Every update, even standing still, so a fresh fix is on hand at the shutter.
    Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 0 }, (l) => {
      fix.current = l;
    }).then((s) => (alive ? subs.push(s) : s.remove()));
    Accelerometer.setUpdateInterval(50);
    Gyroscope.setUpdateInterval(50);
    subs.push(Accelerometer.addListener((v) => pushBounded(accel.current, v)));
    subs.push(Gyroscope.addListener((v) => pushBounded(gyro.current, v)));
    return () => {
      alive = false;
      subs.forEach((s) => s.remove());
    };
  }, [granted, signedIn]);

  async function shoot() {
    if (!camera.current || busy) return;
    // Only a fix from the last 30 s counts: iOS often hands the camera a cached fix from earlier first.
    const position =
      freshFix(fix.current) ?? freshFix(await Location.getLastKnownPositionAsync({ maxAge: FIX_MAX_AGE_MS }));
    if (!position) {
      setError('Still finding your location. Give it a moment outside or near a window.');
      return;
    }
    setBusy(true);
    try {
      // Sessions last 5 minutes; open a fresh one if this one is about to lapse.
      if (session.current && Date.now() - session.current.openedAt > 4 * 60_000) {
        session.current = await startCaptureSession()
          .then((s) => ({ id: s.session_id, nonce: s.nonce, openedAt: Date.now() }))
          .catch(() => null);
      }
      const shutterAt = new Date().toISOString();
      const pic = await camera.current.takePictureAsync({ quality: 0.9, exif: true });
      // Re-encoding drops every EXIF tag, including GPS, before anything leaves the phone.
      const ctx = ImageManipulator.manipulate(pic.uri);
      ctx.resize(pic.width >= pic.height ? { width: LONG_SIDE, height: null } : { width: null, height: LONG_SIDE });
      const out = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
      const signals: CaptureSignals = {
        session_id: session.current?.id ?? null,
        work_id: workId ?? null,
        shutter_at: shutterAt,
        fix: {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy_m: position.coords.accuracy ?? 1000,
          at: new Date(position.timestamp).toISOString(),
          // Android: a mock location provider. iOS: CLLocation.sourceInformation.isSimulatedBySoftware.
          mocked: position.mocked ?? false,
        },
        motion: summarizeMotion(accel.current, gyro.current),
        flash_fired: flashFired(pic.exif),
      };
      setPendingCapture({ uri: out.uri, signals, nonce: session.current?.nonce ?? null });
      router.replace('/capture-result');
    } catch {
      setError("The photo didn't take. Try again.");
      setBusy(false);
    }
  }

  if (!camPerm || !locPerm || !signedIn) return <View style={[styles.fill, { backgroundColor: theme.background }]} />;

  if (!granted) {
    const needCam = !camPerm.granted;
    const needPrecise = !needCam && locPerm.granted && !precise;
    const canAsk = needPrecise ? false : needCam ? camPerm.canAskAgain : locPerm.canAskAgain;
    return (
      <View style={[styles.primer, { backgroundColor: theme.background, paddingTop: insets.top + Spacing.five }]}>
        <ThemedText type="title">{needCam ? 'Camera' : needPrecise ? 'Precise location' : 'Location'}</ThemedText>
        <ThemedText themeColor="textSecondary">
          {needPrecise
            ? 'Captures need Precise Location turned on for Fuit, so we can tell you are standing at the work. Turn it on in Settings, under Location. Only the venue is kept after 30 days.'
            : needCam
            ? 'A capture is a photo you take here, in front of the work. Your photos stay private unless you choose to share one.'
            : 'Fuit checks that you are where the work is when you press the shutter. Only the venue is kept after 30 days.'}
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          style={[styles.primerButton, { backgroundColor: theme.text }]}
          onPress={() => (canAsk ? (needCam ? requestCam() : requestLoc()) : Linking.openSettings())}>
          <Text style={[styles.primerButtonText, { color: theme.background }]}>
            {canAsk ? `Allow ${needCam ? 'camera' : 'location'}` : 'Open Settings to allow'}
          </Text>
        </Pressable>
        <Pressable onPress={() => router.back()} accessibilityRole="button">
          <ThemedText type="link" themeColor="textSecondary">
            Not now
          </ThemedText>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        facing="back"
        flash="off"
        enableTorch={false}
        onCameraReady={() => setReady(true)}
        onMountError={() => setError('The camera could not start.')}
      />
      <View style={[styles.top, { paddingTop: insets.top + Spacing.two }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button">
          <Text style={styles.overlayText}>Close</Text>
        </Pressable>
      </View>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + Spacing.four }]}>
        {error ? <Text style={[styles.overlayText, styles.error]}>{error}</Text> : null}
        <Pressable
          onPress={shoot}
          disabled={!ready || busy}
          accessibilityRole="button"
          accessibilityLabel="Take the capture photo"
          style={[styles.shutter, { opacity: ready && !busy ? 1 : 0.4 }]}>
          <View style={styles.shutterInner} />
        </Pressable>
        <Text style={styles.hint}>Fill the frame with the work. Flash stays off.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: Spacing.four },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center', gap: Spacing.three },
  overlayText: { color: '#fff', fontFamily: BrandFonts.uiMedium, fontSize: 16 },
  error: { textAlign: 'center', paddingHorizontal: Spacing.four },
  hint: { color: 'rgba(255,255,255,0.8)', fontFamily: BrandFonts.ui, fontSize: 13 },
  shutter: { width: 76, height: 76, borderRadius: 38, borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#fff' },
  primer: { flex: 1, padding: Spacing.four, gap: Spacing.three },
  primerButton: { alignSelf: 'flex-start', paddingHorizontal: Spacing.four, paddingVertical: Spacing.two + 4, borderRadius: 6, marginTop: Spacing.two },
  primerButtonText: { fontFamily: BrandFonts.uiSemiBold, fontSize: 15 },
});
