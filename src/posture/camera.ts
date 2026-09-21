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

export async function openCamera(deviceId?: string | null): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("当前环境不支持摄像头");
  }

  const hd: MediaTrackConstraints = {
    width: { ideal: 1280 },
    height: { ideal: 720 },
  };

  const attempts: MediaStreamConstraints[] = [];
  if (deviceId) {
    // USB cams on WebKit often reject deviceId + width/height together.
    attempts.push({ video: { deviceId: { exact: deviceId } }, audio: false });
  }
  attempts.push({ video: { facingMode: "user", ...hd }, audio: false });
  attempts.push({ video: { ...hd }, audio: false });
  attempts.push({ video: true, audio: false });

  let lastError: unknown;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(cameraErrorMessage(lastError));
}

export async function bumpCameraResolution(stream: MediaStream): Promise<void> {
  const track = stream.getVideoTracks()[0];
  if (!track) return;
  const width = track.getSettings().width ?? 0;
  if (width >= 960) return;
  try {
    await track.applyConstraints({
      width: { ideal: 1280 },
      height: { ideal: 720 },
    });
  } catch {
    // camera may not support 720p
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
