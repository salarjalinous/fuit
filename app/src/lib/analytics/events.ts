/** The only events the app sends (PRD section 8). Location only as venue_id or borough. */
export type AnalyticsEvents = {
  onboarding_completed: Record<string, never>;
  permission_location_result: { status: 'granted' | 'denied' | 'undetermined' };
  work_opened: { work_id: string; venue_id?: string };
  capture_started: { venue_id?: string };
  capture_result: { status: string; score_bucket?: string; reason?: string; venue_id?: string };
  points_awarded: { points: number; venue_id?: string };
  streak_extended: { weeks: number };
  exhibit_created: Record<string, never>;
  exhibit_shared: Record<string, never>;
  account_deleted: Record<string, never>;
};

export type AnalyticsEventName = keyof AnalyticsEvents;
