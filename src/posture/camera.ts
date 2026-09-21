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

  const attempts: MediaStreamConstraints[] = [];
  if (deviceId) {
    attempts.push({
      video: {
        deviceId: { exact: deviceId },
        width: { ideal: 640 },
        height: { ideal: 480 },
      },
      audio: false,
    });
  }
  // Virtual webcams (DroidCam / Iriun / USB phone cam) often have no facingMode.
  attempts.push({
    video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
    audio: false,
  });
  attempts.push({
    video: { width: { ideal: 640 }, height: { ideal: 480 } },
    audio: false,
  });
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
