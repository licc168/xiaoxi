// Shared 24-unit line icons, rendered locally in both windows.
const paths: Record<string, string> = {
  update: "M10 3.2a9 9 0 1 0 4 0M12 3v12m-3.6-3.6L12 15l3.6-3.6",
  settings: "M10 3 9.4 5q-1.2.4-2.2 1.3l-2-.4-2 3.5 1.5 1.5v2.3l-1.5 1.5 2 3.5 2-.4q1 .9 2.2 1.3l.6 2h4l.6-2q1.2-.4 2.2-1.3l2 .4 2-3.5-1.5-1.5v-2.3l1.5-1.5-2-3.5-2 .4q-1-.9-2.2-1.3L14 3ZM15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0Z",
  chart: "M4 20v-7h3v7zm6.5 0V4h3v16zm6.5 0V9h3v11z",
  play: "M6.5 4.5q0-1.6 1.5-.8l12 7.5q1.2.8 0 1.6L8 20.3q-1.5.8-1.5-.8Z",
  pause: "M7 5h3v14H7zm7 0h3v14h-3z",
  reset: "M3.5 10a8.5 8.5 0 1 1 1 7M3.5 4.5V10H9",
  cup: "M3 9h14v5a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zm14 1h2a3 3 0 1 1 0 6h-2M7 3v2.5M12 3v2.5",
  down: "m6 9 6 6 6-6",
  close: "M6 6l12 12M6 18 18 6",
  plus: "M5 12h14m-7-7v14",
  minus: "M5 12h14",
  bell: "M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3Zm5 10q2 2 4 0",
  stretch: "M14.4 5a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 1 1 4.8 0ZM2.5 5.5 8 10h8l5.5-4.5M12 10v5m-5.5 6 5.5-6 5.5 6",
  book: "M12 6q-4-3-10-1v14q6-2 10 1 4-3 10-1V5q-6-2-10 1Zm0 0v14",
  tomato: "M12 7c14-5 12 14 0 14S-2 2 12 7Zm-5-3 5 3 5-3m-5 3 1-5m-6 9q-1 1-1 2",
  target: "M21 12a9 9 0 1 1-9-9m4.5 9A4.5 4.5 0 1 1 12 7.5m0 4.5 9-9m-4 0v4h4",
  footsteps: "M5 14C1 9 5 2 8 3s2 7 1 11zm.5 3H9v1.5a1.75 1.75 0 0 1-3.5 0Zm13-6c4-5 0-10-2.5-9s-2.5 6-1.5 9zm-.5 3h-3.5v1.5a1.75 1.75 0 0 0 3.5 0Z",
  voice: "M4 9h4l5-5v16l-5-5H4Zm13 0a5 5 0 0 1 0 6m2.5-9a9 9 0 0 1 0 12",
  beat: "M2 12h4l3-8 5 16 3-8h5",
  lock: "M5 10h14v11H5Zm3 0V7a4 4 0 0 1 8 0v3m-4 4.5v2",
  skip: "M4 5l10 7-10 7zm14 0v14",
};

export function renderIcons() {
  document.querySelectorAll<HTMLElement>("[data-icon]").forEach((el) => {
    const path = paths[el.dataset.icon ?? ""];
    if (!path) return;
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  });
}
