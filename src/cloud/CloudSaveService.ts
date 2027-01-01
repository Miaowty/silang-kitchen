import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc, onSnapshot, setDoc, type Unsubscribe } from 'firebase/firestore';
import { GameBus } from '../game/GameBus';
import {
  OperationType,
  auth,
  db,
  getStandaloneBrowserUrl,
  handleFirestoreError,
  signInWithGooglePopup,
  signOutGoogle,
} from './firebase';

export interface CloudSaveRecord {
  ownerId: string;
  chefName: string;
  day: number;
  pesos: number;
  storyStage: number;
  saveJson: string;
  updatedAt: string;
}

export interface CloudSyncState {
  user: User | null;
  busy: boolean;
  cloudSummary: { chefName: string; day: number; pesos: number; updatedAt: string } | null;
  lastMessage: string | null;
  popupFallbackUrl: string | null;
}

type CloudListener = (state: CloudSyncState) => void;

class CloudSaveServiceImpl {
  private listeners = new Set<CloudListener>();
  private unsubDoc: Unsubscribe | null = null;
  private initialized = false;
  private state: CloudSyncState = {
    user: null,
    busy: false,
    cloudSummary: null,
    lastMessage: null,
    popupFallbackUrl: null,
  };

  public init(): void {
    if (this.initialized) return;
    this.initialized = true;

    onAuthStateChanged(auth, (user) => {
      this.unsubDoc?.();
      this.unsubDoc = null;
      this.state = {
        ...this.state,
        user,
        cloudSummary: user ? this.state.cloudSummary : null,
        popupFallbackUrl: null,
      };
      this.emit();

      if (!user) return;
      const savePath = `saves/${user.uid}`;
      const ref = doc(db, 'saves', user.uid);
      this.unsubDoc = onSnapshot(
        ref,
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as Partial<CloudSaveRecord>;
            this.state.cloudSummary = {
              chefName: String(data.chefName ?? 'Chef'),
              day: Number(data.day ?? 1),
              pesos: Number(data.pesos ?? 0),
              updatedAt: String(data.updatedAt ?? ''),
            };
          } else {
            this.state.cloudSummary = null;
          }
          this.emit();
        },
        (err) => {
          if (String(err.message ?? '').toLowerCase().includes('the client is offline')) {
            this.state.lastMessage = 'Cloud sync is offline right now; local progress is safe.';
            this.emit();
            return;
          }
          handleFirestoreError(err, OperationType.GET, savePath);
        }
      );
    });
  }

  public getState(): CloudSyncState {
    return this.state;
  }

  public subscribe(listener: CloudListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const l of this.listeners) l(this.state);
  }

  private buildPayload(uid: string): CloudSaveRecord {
    const s = GameBus.gsm.state;
    const saveJson = GameBus.gsm.exportSaveJson();
    if (saveJson.length > 180000) {
      throw new Error('Save data exceeds maximum cloud save size.');
    }
    const chefName = (s.chefAppearance?.name || 'Chef').trim().slice(0, 18) || 'Chef';
    return {
      ownerId: uid,
      chefName,
      day: Math.max(1, Math.min(9999, Math.round(s.day))),
      pesos: Math.max(0, Math.min(99999999, Math.round(s.pesos))),
      storyStage: Math.max(1, Math.min(4, Math.round(s.storyStage))),
      saveJson,
      updatedAt: new Date().toISOString().slice(0, 40),
    };
  }

  /**
   * Deferred Google Sign-In on save: prompts Google Sign-In if unauthenticated,
   * then persists the player's save document under saves/{uid}.
   */
  public async saveCurrentGameToCloud(): Promise<boolean> {
    this.state.busy = true;
    this.state.popupFallbackUrl = null;
    this.emit();

    try {
      if (!auth.currentUser) {
        const res = await signInWithGooglePopup();
        if (!res.ok) {
          this.state.lastMessage = res.errorMessage ?? 'Sign in to save to the cloud.';
          if (res.needsStandaloneBrowser) {
            this.state.popupFallbackUrl = getStandaloneBrowserUrl();
          }
          return false;
        }
      }
      const user = auth.currentUser;
      if (!user) return false;

      const savePath = `saves/${user.uid}`;
      const payload = this.buildPayload(user.uid);
      try {
        await setDoc(doc(db, 'saves', user.uid), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, savePath);
      }

      this.state.cloudSummary = {
        chefName: payload.chefName,
        day: payload.day,
        pesos: payload.pesos,
        updatedAt: payload.updatedAt,
      };
      this.state.lastMessage = `Saved Day ${payload.day} to the cloud.`;
      GameBus.toast(`Cloud save synced (Day ${payload.day})`);
      return true;
    } catch (err) {
      this.state.lastMessage = err instanceof Error ? err.message : 'Cloud save failed.';
      GameBus.toast('Could not sync cloud save right now.');
      return false;
    } finally {
      this.state.busy = false;
      this.emit();
    }
  }

  /**
   * Signs in (if needed) and loads the player's cloud save from saves/{uid}.
   */
  public async loadCloudSave(): Promise<boolean> {
    this.state.busy = true;
    this.state.popupFallbackUrl = null;
    this.emit();

    try {
      if (!auth.currentUser) {
        const res = await signInWithGooglePopup();
        if (!res.ok) {
          this.state.lastMessage = res.errorMessage ?? 'Sign in to load your cloud save.';
          if (res.needsStandaloneBrowser) {
            this.state.popupFallbackUrl = getStandaloneBrowserUrl();
          }
          return false;
        }
      }
      const user = auth.currentUser;
      if (!user) return false;

      const savePath = `saves/${user.uid}`;
      let snap;
      try {
        snap = await getDoc(doc(db, 'saves', user.uid));
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, savePath);
      }

      if (!snap.exists()) {
        this.state.lastMessage = 'No cloud save found yet — saving your current game now.';
        return await this.saveCurrentGameToCloud();
      }

      const data = snap.data() as Partial<CloudSaveRecord>;
      if (typeof data.saveJson !== 'string' || !GameBus.gsm.importSaveJson(data.saveJson)) {
        this.state.lastMessage = 'Cloud save data could not be read.';
        return false;
      }

      GameBus.gsm.saveToStorage();
      this.state.lastMessage = `Loaded Day ${GameBus.gsm.state.day} from your cloud save.`;
      GameBus.toast(`Loaded cloud save (Day ${GameBus.gsm.state.day})`);
      return true;
    } catch (err) {
      this.state.lastMessage = err instanceof Error ? err.message : 'Could not load cloud save.';
      GameBus.toast('Could not load cloud save right now.');
      return false;
    } finally {
      this.state.busy = false;
      this.emit();
    }
  }

  /** Silent background sync after sleeping/saving if the player is already signed in. */
  public async syncIfSignedIn(): Promise<void> {
    const user = auth.currentUser;
    if (!user) return;
    const savePath = `saves/${user.uid}`;
    try {
      const payload = this.buildPayload(user.uid);
      await setDoc(doc(db, 'saves', user.uid), payload);
      this.state.cloudSummary = {
        chefName: payload.chefName,
        day: payload.day,
        pesos: payload.pesos,
        updatedAt: payload.updatedAt,
      };
      this.emit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, savePath);
    }
  }

  public async signOut(): Promise<void> {
    await signOutGoogle();
    this.state.lastMessage = 'Signed out of cloud saves.';
    GameBus.toast('Signed out');
    this.emit();
  }
}

export const CloudSaveService = new CloudSaveServiceImpl();
