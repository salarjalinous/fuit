import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BrandFonts, Spacing } from '@/constants/theme';
import type { ExhibitItem } from '@/lib/data/exhibits';
import type { Room } from '@/lib/exhibits/themes';

const SENSITIVE_LABEL: Record<ExhibitItem['work']['sensitivity'], string | null> = {
  none: null,
  human_remains: 'Contains human remains. Shown for context.',
  sacred: 'Sacred or ceremonial object. Shown for context.',
  contested: 'Ownership or repatriation is contested. Shown for context.',
  needs_review: 'Waiting for curator review.',
};

/** Wall, floor and light for one page of a room. Children sit on the wall. */
export function RoomWall({
  room,
  width,
  height,
  children,
}: {
  room: Room;
  width: number;
  height: number;
  children: React.ReactNode;
}) {
  return (
    <View style={{ width, height, backgroundColor: room.wall, overflow: 'hidden' }}>
      <View style={[styles.floor, { height: height * room.floorShare, backgroundColor: room.floor }]} />
      <View style={[styles.wallArea, { bottom: height * room.floorShare }]}>{children}</View>
    </View>
  );
}

/** One work hung on the wall: frame, the whole image, and its wall label. */
export function HungWork({
  room,
  item,
  width,
  height,
}: {
  room: Room;
  item: ExhibitItem;
  width: number;
  height: number;
}) {
  const [aspect, setAspect] = useState(4 / 5);
  const frame = room.frame?.width ?? 0;
  const maxW = width * room.workWidth - frame * 2;
  const maxH = height * 0.5 - frame * 2;
  const w = Math.min(maxW, maxH * aspect);
  const h = w / aspect;
  const serif = room.labelFace === 'serif';
  const byline = [item.work.artist, item.work.dateText].filter(Boolean).join(', ');
  const sensitive = SENSITIVE_LABEL[item.work.sensitivity];

  return (
    <RoomWall room={room} width={width} height={height}>
      <View style={styles.hang}>
        {room.light ? (
          <View
            style={[
              styles.light,
              {
                top: h / 2 + frame - w * 0.66,
                width: w * 1.32,
                height: w * 1.32,
                borderRadius: w * 0.66,
                backgroundColor: room.light.color,
                opacity: room.light.opacity,
              },
            ]}
          />
        ) : null}
        <View
          style={
            room.frame
              ? { borderWidth: frame, borderColor: room.frame.color, padding: room.frame.inner ? 1 : 0 }
              : undefined
          }>
          <View
            style={[
              { width: w, height: h, backgroundColor: room.floor },
              room.frame?.inner ? { borderWidth: 1, borderColor: room.frame.inner } : null,
            ]}>
            {item.work.imageUrl ? (
              <Image
                source={{ uri: item.work.imageUrl }}
                accessibilityLabel={item.work.title}
                style={StyleSheet.absoluteFill}
                contentFit="contain"
                transition={150}
                onLoad={(e) => {
                  const { width: iw, height: ih } = e.source;
                  if (iw > 0 && ih > 0) setAspect(iw / ih);
                }}
              />
            ) : null}
          </View>
        </View>
        <View style={[styles.label, { width: Math.max(w, width * 0.6) }]} testID={`room-label-${item.captureId}`}>
          <ThemedText
            style={{
              color: room.ink,
              fontFamily: serif ? BrandFonts.displayItalic : BrandFonts.uiMedium,
              fontSize: serif ? 20 : 16,
              lineHeight: serif ? 25 : 21,
            }}>
            {item.work.title}
          </ThemedText>
          {byline ? <LabelLine room={room}>{byline}</LabelLine> : null}
          <LabelLine room={room}>{item.work.venueName}</LabelLine>
          {item.work.imageLicense ? <LabelLine room={room}>Image: {item.work.imageLicense}</LabelLine> : null}
          {sensitive ? <LabelLine room={room}>{sensitive}</LabelLine> : null}
          {item.note ? (
            <ThemedText
              style={{
                color: room.ink,
                fontFamily: serif ? BrandFonts.displayRegular : BrandFonts.ui,
                fontSize: 15,
                lineHeight: 21,
                marginTop: Spacing.two,
              }}>
              {item.note}
            </ThemedText>
          ) : null}
        </View>
      </View>
    </RoomWall>
  );
}

function LabelLine({ room, children }: { room: Room; children: React.ReactNode }) {
  return (
    <ThemedText style={{ color: room.inkSecondary, fontFamily: BrandFonts.ui, fontSize: 13, lineHeight: 18 }}>
      {children}
    </ThemedText>
  );
}

/** A small preview of a room for the theme picker: wall, floor and one framed block. */
export function RoomSwatch({ room, size = 76 }: { room: Room; size?: number }) {
  const art = size * room.workWidth * 0.55;
  return (
    <View style={{ width: size, height: size * 1.2, backgroundColor: room.wall, overflow: 'hidden' }}>
      <View style={[styles.floor, { height: size * 1.2 * room.floorShare * 1.4, backgroundColor: room.floor }]} />
      <View style={styles.swatchArt}>
        {room.light ? (
          <View
            style={{
              position: 'absolute',
              width: art * 1.8,
              height: art * 1.8,
              borderRadius: art,
              backgroundColor: room.light.color,
              opacity: room.light.opacity * 1.5,
            }}
          />
        ) : null}
        <View
          style={{
            width: art,
            height: art * 1.25,
            backgroundColor: room.inkSecondary,
            opacity: 0.55,
            borderWidth: room.frame ? Math.max(1, room.frame.width / 3) : 0,
            borderColor: room.frame?.color,
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  floor: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  wallArea: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  hang: { alignItems: 'center', justifyContent: 'center' },
  light: { position: 'absolute' },
  label: { marginTop: Spacing.four, gap: 2 },
  swatchArt: { flex: 1, alignItems: 'center', justifyContent: 'center', marginBottom: '20%' },
});
