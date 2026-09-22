import { unlockAudio } from "../audio";
import { PostureAlerter, requestNotifyPermission } from "./alerts";
import { Calibrator, loadBaseline, saveBaseline } from "./calibration";
import { bumpCameraResolution, listCameras, openCamera } from "./camera";
import { alarmMessage, buildChips, renderChips } from "./chips";
import {
  BLINK_MIN_FPS,
  CALIBRATION_MS,
  RULES,
  TICK_MS,
  distanceRule,
  headTiltRule,
  isDistanceLimit,
  isHeadTiltLimit,
} from "./config";
import { PostureJudge } from "./judge";
import { hasPose, Landmarkers, type RawDetection } from "./landmarkers";
import { computeMetrics } from "./metrics";
import { Overlay } from "./overlay";
import {
  loadCameraId,
  loadDistanceLimit,
  loadHeadTiltLimit,
  loadMutedIssues,
  loadSensitivity,
  saveCameraId,
  saveDistanceLimit,
  saveHeadTiltLimit,
  saveMutedIssues,
  saveSensitivity,
} from "./storage";
import type { Baseline, FrameMetrics, Issue, Sensitivity } from "./types";

export interface PostureHost {
  app: HTMLElement;
  video: HTMLVideoElement;
  canvas: HTMLCanvasElement;
  status: HTMLElement;
  chips: HTMLElement;
  calibrate: HTMLButtonElement;
  sensitivity: HTMLSelectElement;
  tilt: HTMLSelectElement;
  distance: HTMLSelectElement;
  camera: HTMLSelectElement;
}

export class PostureSession {
  private landmarkers: Landmarkers | null = null;
  private judge: PostureJudge | null = null;
  private calibrator: Calibrator | null = null;
  private baseline: Baseline | null = loadBaseline();
  private sensitivity: Sensitivity = loadSensitivity();
  private tiltLimit = loadHeadTiltLimit();
  private distanceLimit = loadDistanceLimit();
  private muted: Set<Issue> = loadMutedIssues();
  private stream: MediaStream | null = null;
  private timer: number | null = null;
  private lastTimestamp = 0;
  private frameCount = 0;
  private fpsWindowStart = 0;
  private currentFps = 0;
  private overlay: Overlay;
  private alerter = new PostureAlerter();
  private generation = 0;
  private starting = false;
  private startPromise: Promise<void> | null = null;
  private facingSamples: number[] = [];
  private worldTiltSamples: number[] = [];

  constructor(private readonly host: PostureHost) {
    this.overlay = new Overlay(host.canvas);
    buildChips(host.chips, (issue) => this.toggleMuted(issue));
    renderChips(host.chips, null, this.muted);
    host.sensitivity.value = this.sensitivity;
    host.sensitivity.addEventListener("change", () => {
      const value = host.sensitivity.value as Sensitivity;
      if (value !== "low" && value !== "normal" && value !== "high") return;
      this.sensitivity = value;
      saveSensitivity(value);
      this.judge?.setSensitivity(value);
    });
    host.tilt.value = String(this.tiltLimit);
    host.tilt.addEventListener("change", () => {
      const value = Number(host.tilt.value);
      if (!isHeadTiltLimit(value)) return;
      this.tiltLimit = value;
      saveHeadTiltLimit(value);
      this.judge?.setHeadTiltLimit(value);
    });
    host.distance.value = String(this.distanceLimit);
    host.distance.addEventListener("change", () => {
      const value = Number(host.distance.value);
      if (!isDistanceLimit(value)) return;
      this.distanceLimit = value;
      saveDistanceLimit(value);
      this.judge?.setDistanceLimit(value);
    });
    host.camera.addEventListener("change", () => {
      const deviceId = host.camera.value;
      saveCameraId(deviceId);
      void this.replaceCamera(deviceId);
    });
    navigator.mediaDevices?.addEventListener("devicechange", () => {
      void this.refreshCameraOptions();
    });
    void this.refreshCameraOptions(loadCameraId());
    if (this.baseline) this.judge = this.createJudge(this.baseline);
    this.setStatus("idle", this.baseline ? "已有校准，打开开关即可监测" : "打开开关后先校准 3 秒");
  }

  get running(): boolean {
    return this.timer !== null || this.starting;
  }

  setAlerts(voice: boolean, sound: boolean): void {
    this.alerter.voice = voice;
    this.alerter.sound = sound;
  }

  async start(): Promise<void> {
    if (this.timer !== null) return;
    if (this.startPromise) return this.startPromise;
    this.startPromise = this.openAndRun();
    try {
      await this.startPromise;
    } finally {
      this.startPromise = null;
    }
  }

  private async openAndRun(): Promise<void> {
    this.starting = true;
    const gen = ++this.generation;
    this.host.calibrate.disabled = true;
    this.setStatus("busy", "正在打开摄像头…");
    try {
      await unlockAudio();
      void requestNotifyPermission();
      const stream = await openCamera(loadCameraId());
      if (gen !== this.generation) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      await this.attachStream(stream);
      await this.refreshCameraOptions(this.currentDeviceId());

      if (!this.landmarkers) {
        this.landmarkers = await Landmarkers.load((delegate) =>
          this.setStatus("busy", `正在加载模型（${delegate}）…`),
        );
        if (gen !== this.generation) {
          this.stop();
          return;
        }
      } else if (this.baseline) {
        this.judge = this.createJudge(this.baseline);
      }

      this.fpsWindowStart = performance.now();
      this.frameCount = 0;
      this.timer = window.setInterval(() => this.tick(), TICK_MS);
      this.host.calibrate.disabled = false;
      this.setStatus(
        this.judge ? "ok" : "busy",
        this.judge ? "坐姿监测中" : "请端正坐好，点校准",
      );
    } catch (error) {
      this.stop();
      void this.refreshCameraOptions();
      this.setStatus("bad", errorMessage(error));
      throw error;
    } finally {
      this.starting = false;
    }
  }

  private async replaceCamera(deviceId: string): Promise<void> {
    if (!this.stream && this.timer === null) return;
    this.setStatus("busy", "正在切换摄像头…");
    try {
      const stream = await openCamera(deviceId || null);
      await this.attachStream(stream);
      await this.refreshCameraOptions(this.currentDeviceId());
      this.setStatus(
        this.judge ? "ok" : "busy",
        this.judge ? "坐姿监测中" : "请端正坐好，点校准",
      );
    } catch (error) {
      this.setStatus("bad", errorMessage(error));
    }
  }

  private async attachStream(stream: MediaStream): Promise<void> {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = stream;
    const video = this.host.video;
    video.srcObject = stream;
    await waitForVideoFrame(video);
    await bumpCameraResolution(stream);
    await waitForVideoFrame(video);
    await video.play();
    this.syncOverlaySize();
    video.closest(".posture-cam")?.classList.add("has-video");
  }

  private syncOverlaySize(): void {
    const width = this.host.video.videoWidth;
    const height = this.host.video.videoHeight;
    if (width > 0 && height > 0) this.overlay.resize(width, height);
  }

  private currentDeviceId(): string {
    return this.stream?.getVideoTracks()[0]?.getSettings().deviceId ?? "";
  }

  private async refreshCameraOptions(selectedId?: string): Promise<void> {
    const select = this.host.camera;
    const cameras = await listCameras();
    const current = selectedId || this.currentDeviceId() || loadCameraId();
    select.replaceChildren();

    const auto = document.createElement("option");
    auto.value = "";
    auto.textContent = "自动";
    select.append(auto);

    for (const camera of cameras) {
      const option = document.createElement("option");
      option.value = camera.id;
      option.textContent = camera.label;
      select.append(option);
    }

    if (current && !cameras.some((camera) => camera.id === current)) {
      const option = document.createElement("option");
      option.value = current;
      option.textContent = "已保存（未连接）";
      select.append(option);
    }

    select.value = [...select.options].some((option) => option.value === current) ? current : "";
    select.parentElement?.toggleAttribute("hidden", cameras.length < 2);
  }

  stop(): void {
    if (this.timer === null && this.stream === null && this.calibrator === null && !this.starting) {
      this.host.app.classList.remove("posture-alarm");
      return;
    }
    this.generation += 1;
    this.starting = false;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.calibrator = null;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.host.video.srcObject = null;
    this.host.video.closest(".posture-cam")?.classList.remove("has-video");
    this.host.calibrate.disabled = false;
    this.overlay.draw(null, null);
    this.alerter.reset();
    this.host.app.classList.remove("posture-alarm");
    renderChips(this.host.chips, null, this.muted);
  }

  async calibrate(): Promise<void> {
    if (this.timer === null) {
      await this.start();
    }
    if (this.timer === null) return;
    this.calibrator = new Calibrator(performance.now(), CALIBRATION_MS);
    this.alerter.hideToast();
    this.setStatus("busy", "校准中，请保持端正坐姿… 0%");
  }

  private createJudge(base: Baseline): PostureJudge {
    const created = new PostureJudge(
      base,
      { ...RULES, headTilt: headTiltRule(this.tiltLimit), tooClose: distanceRule(this.distanceLimit) },
      this.sensitivity,
    );
    created.setMuted(this.muted);
    return created;
  }

  private toggleMuted(issue: Issue): void {
    if (this.muted.has(issue)) this.muted.delete(issue);
    else this.muted.add(issue);
    saveMutedIssues(this.muted);
    this.judge?.setMuted(this.muted);
    renderChips(this.host.chips, null, this.muted);
  }

  private tick(): void {
    if (!this.landmarkers || this.host.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    this.syncOverlaySize();
    if (this.host.video.videoWidth < 16 || this.host.video.videoHeight < 16) return;

    let now = performance.now();
    if (now <= this.lastTimestamp) now = this.lastTimestamp + 1;
    this.lastTimestamp = now;

    let raw: RawDetection;
    try {
      raw = this.landmarkers.detect(this.host.video, now);
    } catch (error) {
      console.warn("posture detect failed", error);
      this.setStatus("bad", "检测失败，请把脸靠近镜头后再试");
      return;
    }
    const metrics = computeMetrics(raw, this.host.video.videoWidth, this.host.video.videoHeight);
    this.trackFps(now);
    if (metrics && (document.hidden || this.currentFps < BLINK_MIN_FPS)) metrics.eyeClosed = null;

    if (this.calibrator) {
      this.calibrator.add(metrics);
      this.setStatus("busy", `校准中，请保持端正坐姿… ${Math.round(this.calibrator.progress(now) * 100)}%`);
      this.overlay.draw(metrics, null);
      if (this.calibrator.isDone(now)) this.finishCalibration(this.calibrator);
      return;
    }

    if (metrics) this.rememberFacing(metrics);
    const verdict = this.judge ? this.judge.update(metrics, now) : null;
    this.overlay.draw(metrics, verdict);
    renderChips(this.host.chips, verdict, this.muted);

    if (!verdict) {
      if (!metrics) this.setStatus("idle", noFaceMessage(raw));
      else this.setStatus("busy", "已对准，请端正坐好，点校准 3 秒");
      return;
    }
    const message = alarmMessage(verdict);
    this.alerter.apply(verdict, message, now, this.host.app);
    if (!metrics) this.setStatus("idle", noFaceMessage(raw));
    else if (verdict.alarm) this.setStatus("bad", message);
    else this.setStatus("ok", "坐姿正常");
  }

  private finishCalibration(current: Calibrator): void {
    this.calibrator = null;
    const result = current.finish();
    if (!result) {
      this.setStatus("bad", "校准失败：请正对摄像头，露出肩膀后重试");
      return;
    }
    this.baseline = result;
    this.facingSamples = [];
    this.worldTiltSamples = [];
    saveBaseline(result);
    this.judge = this.createJudge(result);
    this.alerter.reset();
    this.setStatus("ok", result.shoulders ? "校准完成，开始监测" : "校准完成（未看到肩膀，歪坐/前伸暂不可用）");
  }

  private trackFps(now: number): void {
    this.frameCount += 1;
    if (now - this.fpsWindowStart >= 1000) {
      this.currentFps = (this.frameCount * 1000) / (now - this.fpsWindowStart);
      this.frameCount = 0;
      this.fpsWindowStart = now;
    }
  }

  private setStatus(tone: "idle" | "busy" | "ok" | "bad", text: string): void {
    this.host.status.textContent = text;
    this.host.status.dataset.tone = tone;
  }

  private rememberFacing(metrics: FrameMetrics): void {
    const baseline = this.baseline;
    const baseShoulders = baseline?.shoulders;
    const live = metrics.shoulders;
    if (!baseline || !baseShoulders || !live) return;
    const yawKnown = baseline.yaw !== undefined;
    const worldKnown = typeof baseShoulders.worldTilt === "number";
    if (yawKnown && worldKnown) return;
    if (Math.abs(live.tilt - baseShoulders.tilt) > 5) {
      this.facingSamples = [];
      this.worldTiltSamples = [];
      return;
    }
    this.facingSamples.push(metrics.yaw);
    if (typeof live.worldTilt === "number") this.worldTiltSamples.push(live.worldTilt);
    if (this.facingSamples.length < 8) return;
    const learnedWorld = !worldKnown && this.worldTiltSamples.length >= 8;
    if (!yawKnown) {
      baseline.yaw = this.facingSamples.reduce((sum, value) => sum + value, 0) / this.facingSamples.length;
    }
    if (learnedWorld) {
      baseShoulders.worldTilt =
        this.worldTiltSamples.reduce((sum, value) => sum + value, 0) / this.worldTiltSamples.length;
    }
    this.facingSamples = [];
    if (learnedWorld || typeof live.worldTilt !== "number") this.worldTiltSamples = [];
    if (!yawKnown || learnedWorld) saveBaseline(baseline);
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function noFaceMessage(raw: RawDetection): string {
  if (hasPose(raw)) return "看到人了，请把脸正对镜头、再靠近一点";
  return "未检测到人脸，请正对镜头、靠近一些";
}

function waitForVideoFrame(video: HTMLVideoElement): Promise<void> {
  return new Promise((resolve, reject) => {
    const ready = () => video.videoWidth > 0 && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
    if (ready()) {
      resolve();
      return;
    }
    const timer = window.setTimeout(() => fail(new Error("摄像头画面超时")), 8000);
    const finish = () => {
      cleanup();
      resolve();
    };
    const fail = (error: Error) => {
      cleanup();
      reject(error);
    };
    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeEventListener("loadeddata", finish);
      video.removeEventListener("error", onError);
    };
    const onError = () => fail(new Error("摄像头画面无法播放"));
    video.addEventListener("loadeddata", finish);
    video.addEventListener("error", onError);
    if (ready()) finish();
  });
}
