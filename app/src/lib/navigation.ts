import { router, type Href } from 'expo-router';

/**
 * The camera is owned by the capture thread (app/src/app/camera.tsx, a
 * full-screen modal above the tabs). Until that route lands this navigates to
 * an unmatched route, so the button is only shown when `CAMERA_READY` is true.
 */
export const CAMERA_READY = true;

export function openCamera(workId?: string): void {
  router.push({ pathname: '/camera', params: workId ? { workId } : {} } as unknown as Href);
}

export const workHref = (id: string): Href => ({ pathname: '/work/[id]', params: { id } });

export const exhibitHref = (id: string): Href => ({ pathname: '/exhibit/[id]', params: { id } });
/** Swipe through your captures, starting from one. */
export const capturesHref = (start: string): Href => ({ pathname: '/captures', params: { start } });
/** The exhibit as a visitor sees it: the works hung in its room. */
export const roomHref = (id: string): Href => ({ pathname: '/exhibit/room', params: { id } });
export const addWorksHref = (id: string): Href => ({ pathname: '/exhibit/add', params: { id } });
