import type {
  AdminTrack,
  GameSettings,
  Matchup,
  MatchupCreate,
  MatchupUpdate,
  MediaStatus,
  TrackUpdate,
} from '@beatmatcher/shared';
import { type StoreApi, createStore } from 'zustand/vanilla';
import { api } from '../../api/client.ts';
import { analyseAudioUrl } from '../../audio/analyseTrack.ts';
import { isUnauthorized } from '../lib/errors.ts';
import {
  type AnalysedStatus,
  type GridAnalysisResult,
  type GridPlan,
  planGridUpdate,
} from '../lib/gridAnalysis.ts';
import { applyOrder, sortByPosition } from '../lib/matchupOrder.ts';
import { insertSorted } from '../lib/trackFilters.ts';

/** The part of the API client the admin panel uses (injectable for tests). */
export interface AdminClient {
  auth: Pick<typeof api.auth, 'session' | 'login' | 'logout'>;
  admin: typeof api.admin;
}

/** Beat-grid analysis of one audio file (`analyseAudioUrl` in production). */
export type AnalyseAudio = (
  url: string,
  declaredBpm: number,
  fetchImpl?: typeof fetch,
) => Promise<GridAnalysisResult>;

/** Last analysis of a track during this session (shown as a tooltip). */
export interface GridReport {
  status: AnalysedStatus;
  measuredBpm: number;
  confidence: number;
}

export interface AnalysisOutcome extends GridPlan {
  track: AdminTrack;
  result: GridAnalysisResult;
}

/** Progress of "Analyse all" (kept after it ends to show the summary). */
export interface AnalysisRun {
  running: boolean;
  cancelling: boolean;
  cancelled: boolean;
  total: number;
  done: number;
  currentId: string | null;
  counts: Record<AnalysedStatus | 'failed', number>;
}

export type AuthStatus = 'checking' | 'offline' | 'anonymous' | 'authenticated';
export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

interface AdminData {
  status: LoadStatus;
  tracks: AdminTrack[];
  matchups: Matchup[];
  settings: GameSettings | null;
  media: MediaStatus | null;
  previewId: string | null;
  analysis: AnalysisRun | null;
  /** Tracks whose audio is being analysed right now. */
  analysingIds: ReadonlySet<string>;
  gridReports: Readonly<Record<string, GridReport>>;
}

export interface AdminState extends AdminData {
  auth: AuthStatus;
  /** True when the panel was closed because a request came back with 401. */
  sessionExpired: boolean;
  /** Media status polling interval while a sync is running. */
  pollIntervalMs: number;

  checkSession(): Promise<void>;
  login(key: string): Promise<void>;
  logout(): Promise<void>;

  loadAll(): Promise<void>;
  reloadTracks(): Promise<void>;
  refreshMedia(): Promise<void>;
  startMediaSync(): Promise<void>;

  updateTrack(id: string, update: TrackUpdate): Promise<void>;
  deleteTrack(id: string): Promise<void>;
  uploadTrack(form: FormData): Promise<AdminTrack>;

  createMatchup(input: MatchupCreate): Promise<Matchup>;
  updateMatchup(id: string, update: MatchupUpdate): Promise<void>;
  deleteMatchup(id: string): Promise<void>;
  reorderMatchups(ids: string[]): Promise<void>;

  saveSettings(settings: GameSettings): Promise<GameSettings>;

  togglePreview(track: Pick<AdminTrack, 'id' | 'url'>): Promise<void>;
  stopPreview(): void;

  /** Analyse one track's beat grid and PATCH what differs. */
  analyseTrack(id: string): Promise<AnalysisOutcome>;
  /** Analyse tracks one after the other (progress in `analysis`). */
  analyseTracks(ids: readonly string[]): Promise<AnalysisRun | null>;
  /** Stop "analyse all" after the current track (its download is aborted). */
  cancelAnalysis(): void;
}

export type AdminStore = StoreApi<AdminState>;

export interface AdminStoreOptions {
  client?: AdminClient;
  pollIntervalMs?: number;
  /** Factory for the shared preview player (tests can pass a fake). */
  createAudio?: () => HTMLAudioElement;
  analyse?: AnalyseAudio;
}

const EMPTY_DATA: AdminData = {
  status: 'idle',
  tracks: [],
  matchups: [],
  settings: null,
  media: null,
  previewId: null,
  analysis: null,
  analysingIds: new Set(),
  gridReports: {},
};

const isAbort = (error: unknown) => (error as Error | undefined)?.name === 'AbortError';

function pick<T extends object>(source: T, keys: readonly PropertyKey[]): Partial<T> {
  return Object.fromEntries(keys.map((k) => [k, source[k as keyof T]])) as Partial<T>;
}

export function createAdminStore({
  client = api,
  pollIntervalMs = 2000,
  createAudio = () => new Audio(),
  analyse = analyseAudioUrl,
}: AdminStoreOptions = {}): AdminStore {
  let audio: HTMLAudioElement | null = null;
  let reorderSeq = 0;
  let batch: AbortController | null = null;

  return createStore<AdminState>()((set, get) => {
    const stopAudio = () => {
      audio?.pause();
    };

    /** Session expired: back to the login screen. */
    const expire = () => {
      stopAudio();
      batch?.abort();
      set({ ...EMPTY_DATA, auth: 'anonymous', sessionExpired: true });
    };

    const guard = async <T>(promise: Promise<T>): Promise<T> => {
      try {
        return await promise;
      } catch (error) {
        if (isUnauthorized(error)) expire();
        throw error;
      }
    };

    const patchTrack = (id: string, patch: Partial<AdminTrack>) =>
      set((s) => ({ tracks: s.tracks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
    const patchMatchup = (id: string, patch: Partial<Matchup>) =>
      set((s) => ({ matchups: s.matchups.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));

    const setAnalysing = (id: string, on: boolean) =>
      set((s) => {
        const next = new Set(s.analysingIds);
        if (on) next.add(id);
        else next.delete(id);
        return { analysingIds: next };
      });

    const updateRun = (patch: Partial<AnalysisRun>) =>
      set((s) => (s.analysis ? { analysis: { ...s.analysis, ...patch } } : {}));

    const analyseOne = async (id: string, signal?: AbortSignal): Promise<AnalysisOutcome> => {
      const track = get().tracks.find((t) => t.id === id);
      if (!track) throw new Error(`Unknown track ${id}`);
      setAnalysing(id, true);
      try {
        const fetchImpl: typeof fetch = (input, init) => fetch(input, { ...init, signal });
        const result = await analyse(track.url, track.bpm, fetchImpl);
        // compare with the latest values (the admin may have edited the track meanwhile)
        const latest = get().tracks.find((t) => t.id === id) ?? track;
        const plan = planGridUpdate(latest, result);
        if (plan.update) await get().updateTrack(id, plan.update);
        set((s) => ({
          gridReports: {
            ...s.gridReports,
            [id]: {
              status: plan.status,
              measuredBpm: result.measuredBpm,
              confidence: result.confidence,
            },
          },
        }));
        return { ...plan, track: latest, result };
      } finally {
        setAnalysing(id, false);
      }
    };

    const getAudio = () => {
      if (!audio) {
        audio = createAudio();
        audio.loop = true;
        audio.preload = 'none';
        audio.addEventListener('error', () => set({ previewId: null }));
      }
      return audio;
    };

    return {
      ...EMPTY_DATA,
      auth: 'checking',
      sessionExpired: false,
      pollIntervalMs,

      async checkSession() {
        set({ auth: 'checking' });
        try {
          const session = await client.auth.session();
          set({ auth: session.authenticated ? 'authenticated' : 'anonymous' });
        } catch {
          set({ auth: 'offline' });
        }
      },

      async login(key) {
        await client.auth.login(key);
        set({ ...EMPTY_DATA, auth: 'authenticated', sessionExpired: false });
      },

      async logout() {
        await guard(client.auth.logout());
        stopAudio();
        batch?.abort();
        set({ ...EMPTY_DATA, auth: 'anonymous', sessionExpired: false });
      },

      async loadAll() {
        set({ status: 'loading' });
        void get()
          .refreshMedia()
          .catch(() => set({ media: null }));
        try {
          const [tracks, matchups, settings] = await guard(
            Promise.all([
              client.admin.listTracks(),
              client.admin.listMatchups(),
              client.admin.getSettings(),
            ]),
          );
          set({ status: 'ready', tracks, matchups: sortByPosition(matchups), settings });
        } catch (error) {
          if (!isUnauthorized(error)) set({ status: 'error' });
          throw error;
        }
      },

      async reloadTracks() {
        const tracks = await guard(client.admin.listTracks());
        set({ tracks });
      },

      async refreshMedia() {
        const before = get().media;
        const media = await guard(client.admin.mediaStatus());
        set({ media });
        if (before?.syncing && !media.syncing) await get().reloadTracks();
      },

      async startMediaSync() {
        await guard(client.admin.mediaSync());
        const { media, tracks } = get();
        const available = tracks.filter((t) => t.available).length;
        set({
          media: {
            ...(media ?? {
              total: tracks.length,
              available,
              missing: tracks.length - available,
              lastError: null,
            }),
            syncing: true,
          },
        });
      },

      async updateTrack(id, update) {
        const before = get().tracks.find((t) => t.id === id);
        if (!before) return;
        const revert = pick(before, Object.keys(update));
        patchTrack(id, update);
        try {
          const saved = await guard(client.admin.updateTrack(id, update));
          set((s) => ({ tracks: s.tracks.map((t) => (t.id === id ? saved : t)) }));
        } catch (error) {
          patchTrack(id, revert);
          throw error;
        }
      },

      async deleteTrack(id) {
        await guard(client.admin.deleteTrack(id));
        if (get().previewId === id) get().stopPreview();
        // The API deletes the matchups that used the track as well.
        set((s) => ({
          tracks: s.tracks.filter((t) => t.id !== id),
          matchups: s.matchups.filter((m) => m.leftTrackId !== id && m.rightTrackId !== id),
        }));
      },

      async uploadTrack(form) {
        const track = await guard(client.admin.uploadTrack(form));
        set((s) => ({ tracks: insertSorted(s.tracks, track) }));
        return track;
      },

      async createMatchup(input) {
        const matchup = await guard(client.admin.createMatchup(input));
        set((s) => ({ matchups: sortByPosition([...s.matchups, matchup]) }));
        return matchup;
      },

      async updateMatchup(id, update) {
        const before = get().matchups.find((m) => m.id === id);
        if (!before) return;
        const revert = pick(before, Object.keys(update));
        patchMatchup(id, update);
        try {
          const saved = await guard(client.admin.updateMatchup(id, update));
          patchMatchup(id, saved);
        } catch (error) {
          patchMatchup(id, revert);
          throw error;
        }
      },

      async deleteMatchup(id) {
        await guard(client.admin.deleteMatchup(id));
        set((s) => ({ matchups: s.matchups.filter((m) => m.id !== id) }));
      },

      async reorderMatchups(ids) {
        const seq = ++reorderSeq;
        const before = get().matchups;
        set({ matchups: applyOrder(before, ids) });
        try {
          const saved = await guard(client.admin.reorderMatchups(ids));
          // A newer reorder may already be on its way: keep its optimistic order.
          if (seq === reorderSeq) set({ matchups: sortByPosition(saved) });
        } catch (error) {
          if (seq === reorderSeq && get().auth === 'authenticated') set({ matchups: before });
          throw error;
        }
      },

      async saveSettings(settings) {
        const saved = await guard(client.admin.updateSettings(settings));
        set({ settings: saved });
        return saved;
      },

      async togglePreview(track) {
        const player = getAudio();
        if (get().previewId === track.id) {
          get().stopPreview();
          return;
        }
        player.pause();
        player.src = track.url;
        set({ previewId: track.id });
        try {
          await player.play();
        } catch (error) {
          if (get().previewId === track.id) set({ previewId: null });
          // play() is aborted when another preview starts: not an error.
          if ((error as Error | undefined)?.name !== 'AbortError') throw error;
        }
      },

      stopPreview() {
        stopAudio();
        set({ previewId: null });
      },

      analyseTrack(id) {
        return analyseOne(id);
      },

      async analyseTracks(ids) {
        if (get().analysis?.running) return get().analysis;
        const controller = new AbortController();
        batch = controller;
        const counts: AnalysisRun['counts'] = { verified: 0, corrected: 0, doubtful: 0, failed: 0 };
        let done = 0;
        set({
          analysis: {
            running: true,
            cancelling: false,
            cancelled: false,
            total: ids.length,
            done,
            currentId: null,
            counts: { ...counts },
          },
        });
        for (const id of ids) {
          if (controller.signal.aborted || get().auth !== 'authenticated') break;
          if (get().tracks.some((t) => t.id === id)) {
            updateRun({ currentId: id });
            try {
              const outcome = await analyseOne(id, controller.signal);
              counts[outcome.status] += 1;
            } catch (error) {
              if (isUnauthorized(error) || isAbort(error)) break;
              counts.failed += 1;
            }
          }
          done += 1;
          updateRun({ done, counts: { ...counts } });
        }
        if (batch === controller) batch = null;
        if (get().auth !== 'authenticated') return null;
        updateRun({
          running: false,
          cancelling: false,
          currentId: null,
          cancelled: controller.signal.aborted,
        });
        return get().analysis;
      },

      cancelAnalysis() {
        if (!batch) return;
        batch.abort();
        updateRun({ cancelling: true });
      },
    };
  });
}
