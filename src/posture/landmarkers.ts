import {
  FaceLandmarker,
  FilesetResolver,
  PoseLandmarker,
  type FaceLandmarkerResult,
  type PoseLandmarkerResult,
} from "@mediapipe/tasks-vision";
import { MODEL_URLS, WASM_PATH } from "./config";

export interface RawDetection {
  face: FaceLandmarkerResult;
  pose: PoseLandmarkerResult;
}

type Delegate = "GPU" | "CPU";

const EMPTY: RawDetection = {
  face: {
    faceLandmarks: [],
    faceBlendshapes: [],
    facialTransformationMatrixes: [],
  },
  pose: { landmarks: [], worldLandmarks: [], close() {} } as PoseLandmarkerResult,
};

const MAX_DETECT_SIDE = 960;

export class Landmarkers {
  private readonly frame = document.createElement("canvas");
  private readonly frameCtx: CanvasRenderingContext2D;

  private constructor(
    private readonly face: FaceLandmarker,
    private readonly pose: PoseLandmarker,
    readonly delegate: Delegate,
  ) {
    const ctx = this.frame.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("无法创建检测画布");
    this.frameCtx = ctx;
  }

  static async load(onAttempt: (delegate: Delegate) => void): Promise<Landmarkers> {
    const vision = await FilesetResolver.forVisionTasks(WASM_PATH);

    for (const delegate of ["GPU", "CPU"] as const) {
      try {
        onAttempt(delegate);
        const face = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL_URLS.face, delegate },
          runningMode: "VIDEO",
          numFaces: 1,
          minFaceDetectionConfidence: 0.3,
          minFacePresenceConfidence: 0.3,
          minTrackingConfidence: 0.3,
          outputFacialTransformationMatrixes: true,
          outputFaceBlendshapes: false,
        });
        const pose = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL_URLS.pose, delegate },
          runningMode: "VIDEO",
          numPoses: 1,
          minPoseDetectionConfidence: 0.4,
          minPosePresenceConfidence: 0.4,
          minTrackingConfidence: 0.4,
        });
        return new Landmarkers(face, pose, delegate);
      } catch (error) {
        console.warn(`Failed to create landmarkers with ${delegate} delegate`, error);
        if (delegate === "CPU") throw error;
      }
    }
    throw new Error("无法加载坐姿模型");
  }

  detect(video: HTMLVideoElement, timestampMs: number): RawDetection {
    const frame = this.grabFrame(video);
    if (!frame) return EMPTY;
    return {
      face: this.face.detectForVideo(frame, timestampMs),
      pose: this.pose.detectForVideo(frame, timestampMs),
    };
  }

  close(): void {
    this.face.close();
    this.pose.close();
  }

  private grabFrame(video: HTMLVideoElement): HTMLCanvasElement | null {
    const srcW = video.videoWidth;
    const srcH = video.videoHeight;
    if (srcW < 16 || srcH < 16) return null;
    const scale = Math.min(1, MAX_DETECT_SIDE / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));
    if (this.frame.width !== width || this.frame.height !== height) {
      this.frame.width = width;
      this.frame.height = height;
    }
    this.frameCtx.drawImage(video, 0, 0, width, height);
    return this.frame;
  }
}

export function hasPose(raw: RawDetection): boolean {
  return Boolean(raw.pose.landmarks[0]?.length);
}
