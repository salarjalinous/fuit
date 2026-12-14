/** The only events the app sends (PRD section 8). Location only as venue_id or borough. */
export type AnalyticsEvents = {
  onboarding_completed: Record<string, never>;
  permission_location_result: { status: 'granted' | 'denied' | 'undetermined' };
  work_opened: { work_id: string; venue_id?: string };
  capture_started: { venue_id?: string };
  capture_result: { status: string; score_bucket?: string; reason?: string; venue_id?: string };
  /** A capture saved on the phone because there was no connection. Counts only. */
  capture_queued: { queue_size: number };
  /** Queued captures sent after reconnecting. Counts only, never venues or coordinates. */
  capture_queue_flushed: { uploaded: number; verified: number; pending: number; rejected: number; remaining: number };
  points_awarded: { points: number; venue_id?: string };
  streak_extended: { weeks: number };
  exhibit_created: Record<string, never>;
  exhibit_shared: Record<string, never>;
  account_deleted: Record<string, never>;
};

export type AnalyticsEventName = keyof AnalyticsEvents;
