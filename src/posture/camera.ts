export interface CameraDevice {
  id: string;
  label: string;
}

export async function listCameras(): Promise<CameraDevice[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((device) => device.kind === "videoinput" && device.deviceId)
    .map((device, index) => ({
      id: device.deviceId,
      label: device.label.trim() || `摄像头 ${index + 1}`,
    }));
}

function videoConstraints(extra: MediaTrackConstraints): MediaStreamConstraints {
  return { video: extra, audio: false };
}

export async function openCamera(deviceId?: string | null): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("当前环境不支持摄像头");
  }

  const fullHd: MediaTrackConstraints = { width: { ideal: 1920 }, height: { ideal: 1080 } };
  const hd: MediaTrackConstraints = { width: { ideal: 1280 }, height: { ideal: 720 } };
  const attempts: MediaStreamConstraints[] = [];
  if (deviceId) {
    const exact = { deviceId: { exact: deviceId } };
    attempts.push(videoConstraints({ ...exact, ...fullHd }));
    attempts.push(videoConstraints({ ...exact, ...hd }));
    // Some USB cameras reject deviceId together with a resolution.
    attempts.push({ video: exact, audio: false });
  }
  attempts.push(videoConstraints({ facingMode: "user", ...fullHd }));
  attempts.push(videoConstraints({ ...fullHd }));
  attempts.push(videoConstraints(hd));
  attempts.push({ video: true, audio: false });

  let lastError: unknown;
  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      await bumpCameraResolution(stream);
      return stream;
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(cameraErrorMessage(lastError));
}

const PREFERRED_MODES = [
  { width: 1920, height: 1080 },
  { width: 1600, height: 1200 },
  { width: 1280, height: 960 },
  { width: 1280, height: 720 },
] as const;

export async function bumpCameraResolution(stream: MediaStream): Promise<void> {
  const track = stream.getVideoTracks()[0];
  if (!track) return;
  track.contentHint = "detail";
  const current = track.getSettings().width ?? 0;
  if (current >= 1600) return;

  const caps = track.getCapabilities?.();
  const maxW = caps?.width?.max ?? 1920;
  const maxH = caps?.height?.max ?? 1080;
  const modes = PREFERRED_MODES.filter((mode) => mode.width <= maxW && mode.height <= maxH);
  const ladder = modes.length > 0 ? modes : PREFERRED_MODES;

  for (const mode of ladder) {
    if (current >= mode.width) return;
    const size = { width: { exact: mode.width }, height: { exact: mode.height } };
    for (const constraints of [size, { ...size, frameRate: { ideal: 30 } }]) {
      try {
        await track.applyConstraints(constraints);
        const width = track.getSettings().width ?? 0;
        if (width >= mode.width - 16) return;
      } catch {
        // this mode is not in the camera's list
      }
    }
  }
}

export function cameraErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (
    name === "NotFoundError" ||
    name === "OverconstrainedError" ||
    name === "DevicesNotFoundError"
  ) {
    return "没找到摄像头。把手机当摄像头连上后，点校准重试。";
  }
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "没有摄像头权限，请允许小息使用摄像头。";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "摄像头被其他程序占用，关掉后再试。";
  }
  if (error instanceof Error && error.message) return error.message;
  return "无法打开摄像头";
}
