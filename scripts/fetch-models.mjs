import { createWriteStream, existsSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const destDir = fileURLToPath(new URL("../public/models/", import.meta.url));

const files = [
  {
    name: "face_landmarker.task",
    urls: [
      "https://cdn.jsdelivr.net/gh/LinklyAI/upright@main/public/models/face_landmarker.task",
      "https://raw.githubusercontent.com/LinklyAI/upright/main/public/models/face_landmarker.task",
      "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
    ],
    minBytes: 1_000_000,
  },
  {
    name: "pose_landmarker_lite.task",
    urls: [
      "https://cdn.jsdelivr.net/gh/LinklyAI/upright@main/public/models/pose_landmarker_lite.task",
      "https://raw.githubusercontent.com/LinklyAI/upright/main/public/models/pose_landmarker_lite.task",
      "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
    ],
    minBytes: 1_000_000,
  },
];

mkdirSync(destDir, { recursive: true });

async function download(file) {
  const dest = join(destDir, file.name);
  if (existsSync(dest) && statSync(dest).size >= file.minBytes) {
    console.log(`skip ${file.name} (${statSync(dest).size} bytes)`);
    return;
  }
  let lastError = null;
  for (const url of file.urls) {
    try {
      console.log(`fetch ${file.name} from ${url}`);
      const res = await fetch(url, { redirect: "follow" });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
      const size = statSync(dest).size;
      if (size < file.minBytes) throw new Error(`too small: ${size}`);
      console.log(`saved ${file.name} (${size} bytes)`);
      return;
    } catch (error) {
      lastError = error;
      console.warn(`failed ${url}: ${error instanceof Error ? error.message : error}`);
    }
  }
  throw lastError ?? new Error(`could not download ${file.name}`);
}

for (const file of files) {
  await download(file);
}
