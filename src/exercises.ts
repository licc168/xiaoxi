export type MoveId =
  | "idle"
  | "breathe"
  | "neck-lr"
  | "neck-ud"
  | "neck-roll"
  | "shrug"
  | "shoulder-roll"
  | "chest-open"
  | "twist"
  | "side-bend"
  | "reach-up"
  | "wrists"
  | "eyes"
  | "shake"
  | "pelvis"
  | "hip"
  | "glute"
  | "ankle-pump"
  | "heel-raise"
  | "walk"
  | "chin";

export interface Exercise {
  id: string;
  name: string;
  section: string;
  instruction: string;
  speakStart: string;
  cues: string[];
  move: MoveId;
  sets: number;
  closing?: boolean;
}

export const ROUTINE: Exercise[] = [
  {
    id: "breathe",
    name: "深呼吸",
    section: "准备活动",
    instruction: "双臂从体侧缓缓上举至头上，吸气；落下时慢慢呼气，肩膀放松。",
    speakStart: "准备活动，深呼吸。双臂慢慢举起，吸气。落下，呼气。",
    cues: ["吸气，举手", "呼气，落下", "再吸一次", "慢慢呼气"],
    move: "breathe",
    sets: 4,
  },
  {
    id: "neck-lr",
    name: "左右转头",
    section: "颈部运动",
    instruction: "一拍向左转头，停一拍；回正。再向右转头，停一拍，回正。动作要慢。",
    speakStart: "颈部运动。向左转头，停两拍。回正。向右转头。",
    cues: ["向左看", "回正，向右看", "再来一次，向左", "向右，回正"],
    move: "neck-lr",
    sets: 4,
  },
  {
    id: "neck-ud",
    name: "低头仰头",
    section: "颈部运动",
    instruction: "轻轻低头看脚尖，停两拍；再慢慢仰头看天花板，停两拍。不要猛甩。",
    speakStart: "低头看脚尖，停一停。再慢慢仰头。",
    cues: ["低头", "仰头", "再低头", "再仰头"],
    move: "neck-ud",
    sets: 4,
  },
  {
    id: "neck-roll",
    name: "头部环绕",
    section: "颈部运动",
    instruction: "头部沿圆周缓慢环绕，一圈八拍。幅度小一些，感到晕就减小动作。",
    speakStart: "头部慢慢环绕，跟着画圈，不要急。",
    cues: ["顺时针慢转", "再转一圈", "换个方向", "慢慢转回来"],
    move: "neck-roll",
    sets: 4,
  },
  {
    id: "shrug",
    name: "耸肩放松",
    section: "肩部运动",
    instruction: "双肩同时向上耸起，贴近耳朵，停两拍；再彻底放下，体会放松。",
    speakStart: "肩部运动。耸肩，停一停，再放下。",
    cues: ["耸肩", "放下", "再耸肩", "彻底放松"],
    move: "shrug",
    sets: 4,
  },
  {
    id: "shoulder-roll",
    name: "肩部绕环",
    section: "肩部运动",
    instruction: "双肩由前向后缓慢绕环，再由后向前。打开胸口，远离键盘。",
    speakStart: "双肩由前向后绕环。打开胸口。",
    cues: ["向后绕", "继续向后", "换向前绕", "再绕一圈"],
    move: "shoulder-roll",
    sets: 4,
  },
  {
    id: "chest-open",
    name: "扩胸运动",
    section: "扩胸运动",
    instruction: "双臂胸前平屈，向两侧打开后振两次，再慢慢合拢。抬头挺胸。",
    speakStart: "扩胸运动。双臂打开，扩胸。再向前合拢。",
    cues: ["打开扩胸", "向前合拢", "再打开", "挺胸抬头"],
    move: "chest-open",
    sets: 4,
  },
  {
    id: "twist",
    name: "体转运动",
    section: "腰部运动",
    instruction: "两脚分开站稳，双臂侧平举。上体转到一侧停两拍，再转另一侧。髋和脚不要跟着转。",
    speakStart: "体转运动。向左转体，再向右转体。脚不要动。",
    cues: ["向左转", "向右转", "再向左", "再向右"],
    move: "twist",
    sets: 4,
  },
  {
    id: "side-bend",
    name: "体侧运动",
    section: "腰部运动",
    instruction: "一手叉腰，另一臂上举，上体向侧弯。左右交替，呼吸均匀。",
    speakStart: "体侧运动。左手叉腰，右手上举，向左侧弯。",
    cues: ["向左弯", "向右弯", "再向左", "再向右"],
    move: "side-bend",
    sets: 4,
  },
  {
    id: "reach-up",
    name: "举手伸展",
    section: "上肢运动",
    instruction: "交替将一只手臂尽量向上伸，脚跟微微提起，把身体拉长。",
    speakStart: "举手伸展。左手尽量向上，换右手。把身体拉长。",
    cues: ["左手向上", "右手向上", "再拉长一点", "换手伸展"],
    move: "reach-up",
    sets: 4,
  },
  {
    id: "wrists",
    name: "手腕绕环",
    section: "腕部运动",
    instruction: "双臂稍稍抬起，只转手腕画圈，先向外再向内。打字久了特别需要。",
    speakStart: "手腕绕环。握空心拳，慢慢转手腕。",
    cues: ["向外转", "继续转", "换向内转", "再转一圈"],
    move: "wrists",
    sets: 4,
  },
  {
    id: "eyes",
    name: "远近调节",
    section: "眼保健操",
    instruction: "先看远处六米外的一个点，再看自己的指尖。眨眨眼，让眼睛休息。",
    speakStart: "眼保健操。先看远处，再看指尖。眨眨眼。",
    cues: ["看远处", "看指尖", "再看远处", "轻轻眨眼"],
    move: "eyes",
    sets: 4,
  },
  {
    id: "shake",
    name: "抖动放松",
    section: "整理运动",
    instruction: "双手自然下垂，轻轻抖动手腕和肩膀，脚也跟着弹一弹。课间操结束。",
    speakStart: "整理运动。抖动双手，放松肩膀。很好，休息一下。",
    cues: ["抖动手腕", "放松肩膀", "再抖一抖", "深呼一口气"],
    move: "shake",
    sets: 2,
    closing: true,
  },
];

export type FocusId =
  | "general"
  | "legs"
  | "pelvis"
  | "head"
  | "chest"
  | "neck"
  | "wrists"
  | "eyes"
  | "side";

export const FOCUSES: { id: FocusId; label: string }[] = [
  { id: "general", label: "通用课间操" },
  { id: "legs", label: "小腿保健" },
  { id: "pelvis", label: "骨盆前倾" },
  { id: "head", label: "头前引" },
  { id: "chest", label: "圆肩含胸" },
  { id: "neck", label: "颈肩" },
  { id: "wrists", label: "手腕" },
  { id: "eyes", label: "眼睛" },
  { id: "side", label: "身体一侧" },
];

/** Shown with a chosen focus. Not a waiver: injury disclaimers do not hold. */
export const FOCUS_NOTE =
  "这是可选的工间活动，不是医疗或姿势矫正。疼、麻、头晕就停。";

export const LEG_NOTE =
  "不舒服就停。单腿突然肿胀或疼痛，请尽快就医。若伴胸痛或呼吸困难，立即呼叫急救。";

const FOCUS_IDS = new Set<string>(FOCUSES.map((item) => item.id));

export function normalizeFocus(focus: string | undefined | null): FocusId {
  return focus && FOCUS_IDS.has(focus) ? (focus as FocusId) : "general";
}

function pick(id: string): Exercise {
  const found = ROUTINE.find((item) => item.id === id);
  if (!found) throw new Error(`missing exercise ${id}`);
  return found;
}

function withCopy(base: Exercise, patch: Partial<Exercise> & { id: string }): Exercise {
  return { ...base, ...patch };
}

const PELVIS: Exercise[] = [
  {
    id: "pelvis-rock",
    name: "骨盆前后倾",
    section: "髋和腰",
    instruction: "坐或站都可以。骨盆慢慢向前倾，再慢慢向后收，停在你觉得好待的位置。肩膀别跟着晃。疼就减小幅度。",
    speakStart: "髋和腰。骨盆慢慢向前，再慢慢收回来。肩膀别晃。",
    cues: ["慢慢向前", "再收回来", "停在中间", "肩膀别晃"],
    move: "pelvis",
    sets: 4,
  },
  {
    id: "pelvis-hip",
    name: "大腿根前侧",
    section: "髋和腰",
    instruction: "扶着桌子或椅背。一只脚向后撤半步，后膝微屈。大腿根前面有拉伸感就停住，再换另一侧。",
    speakStart: "扶稳。一只脚向后撤一点。有拉伸感就停，再换边。",
    cues: ["左侧向后撤", "换右侧", "再做左侧", "再换右侧"],
    move: "hip",
    sets: 4,
  },
  {
    id: "pelvis-glute",
    name: "夹臀",
    section: "髋和腰",
    instruction: "呼气时轻轻夹一下臀，停两秒再放松。腰不要向后硬撑。方便躺下时，可以改成屈膝把髋抬起再放下。",
    speakStart: "呼气夹一下臀，再放松。腰不要向后撑。",
    cues: ["呼气夹一下", "放松", "再夹一下", "腰不要后撑"],
    move: "glute",
    sets: 4,
  },
  {
    id: "pelvis-ribs",
    name: "呼气收肋骨",
    section: "髋和腰",
    instruction: "回到刚才好待的位置。吸气时肚子轻轻鼓，呼气时肋骨向下收。不要憋气。",
    speakStart: "吸气。呼气时肋骨轻轻落下。不要憋气。",
    cues: ["吸气", "肋骨落下", "再吸一次", "慢慢呼气"],
    move: "breathe",
    sets: 4,
  },
  withCopy(pick("shake"), { id: "pelvis-shake" }),
];

const chin: Exercise = {
  id: "chin",
  name: "收下巴",
  section: "头和颈",
  instruction: "眼睛看前方。下巴轻轻往后收，像后脑靠近衣领，停两拍再松开。不要仰头，也不要用力低头。",
  speakStart: "眼睛看前方。下巴轻轻往后收，不要仰头。",
  cues: ["下巴后收", "松开", "再收一次", "不要仰头"],
  move: "chin",
  sets: 4,
};

const LEGS: Exercise[] = [
  {
    id: "ankle-pump",
    name: "坐姿踝泵",
    section: "小腿保健 · 1 / 3",
    instruction: "坐稳，双脚稍向前伸。脚尖慢慢勾向自己，再向前伸展，幅度以舒服为准。",
    speakStart: "坐稳，脚尖慢慢勾起，再向前伸。",
    cues: ["", "勾脚，向前伸", "放松，慢慢来", "勾脚，再伸展", "保持呼吸", "再来一次"],
    move: "ankle-pump",
    sets: 6,
  },
  {
    id: "heel-raise",
    name: "扶稳提踵",
    section: "小腿保健 · 2 / 3",
    instruction: "起身扶稳桌沿，前脚掌着地。慢慢抬起双脚跟，再轻轻落下。也可以坐着做。",
    speakStart: "起身扶稳桌沿，也可以坐着做。",
    cues: ["", "抬起脚跟，慢慢落下", "轻轻踮脚，再放下", "自然呼吸", "慢慢抬起，再落下", "最后一次"],
    move: "heel-raise",
    sets: 6,
  },
  {
    id: "walk",
    name: "离座走走",
    section: "小腿保健 · 3 / 3",
    instruction: "离开屏幕，按舒服的步子走一走。累了就坐下休息，可以把双腿稍稍垫高。",
    speakStart: "离开屏幕，轻松走走。累了就坐下休息。",
    cues: [],
    move: "walk",
    sets: 1,
  },
];

const ROUTINES: Record<FocusId, Exercise[]> = {
  general: ROUTINE,
  legs: LEGS,
  pelvis: PELVIS,
  head: [
    chin,
    withCopy(pick("chest-open"), {
      id: "head-chest",
      section: "头和胸口",
      name: "打开胸口",
      instruction: "双臂向两侧慢慢打开，肩胛轻轻靠拢，下巴保持微收。不要把头仰起来。",
      speakStart: "双臂打开。下巴微收，不要仰头。",
      cues: ["打开", "肩放松", "再打开", "下巴别抬"],
    }),
    pick("shoulder-roll"),
    pick("shake"),
  ],
  chest: [pick("chest-open"), pick("shoulder-roll"), pick("reach-up"), pick("shake")],
  neck: [pick("shrug"), pick("neck-lr"), pick("side-bend"), pick("shake")],
  wrists: [pick("wrists"), pick("shake")],
  eyes: [pick("eyes"), pick("breathe"), pick("shake")],
  side: [
    withCopy(pick("side-bend"), {
      id: "side-easy",
      instruction: "一手叉腰，另一臂上举，上体向侧弯。幅度自己定，觉得紧就停住。不要甩。",
      speakStart: "向一侧弯。幅度自己定，觉得紧就停。",
      cues: ["向左弯", "向右弯", "再向左", "再向右"],
    }),
    withCopy(pick("twist"), {
      id: "side-twist",
      instruction: "两脚分开站稳。上体慢慢转到一侧再回来，髋和脚不要跟着转。疼就停。",
      speakStart: "慢慢转体。脚不要动，疼就停。",
    }),
    pick("shake"),
  ],
};

export function routineFor(focus: string | undefined | null): Exercise[] {
  return ROUTINES[normalizeFocus(focus)];
}

// Keep the sequence even in a 45-second preview. Leave the rest for walking
// at the user's own pace instead of cycling through seated and standing moves.
export function legBreakFor(totalMs: number): Exercise[] {
  const sets = Math.floor(totalMs / (3 * phraseMs()));
  const [pump, raise, walk] = LEGS;
  if (sets < 1) return [walk];
  return [
    { ...pump, sets: Math.min(sets, pump.sets) },
    { ...raise, sets: Math.min(sets, raise.sets) },
    walk,
  ];
}

export const BEAT_MS = 560;
export const BEATS_PER_SET = 8;

export function formatClock(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function phraseMs(): number {
  return BEATS_PER_SET * BEAT_MS;
}

export function exerciseDurationMs(ex: Exercise): number {
  return ex.sets * phraseMs();
}
