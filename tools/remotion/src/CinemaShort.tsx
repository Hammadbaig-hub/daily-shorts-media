/**
 * Bright Life — cinematic "Myth ya Fact?" Short (since 2026-12-15).
 * Real-time 3D (React Three Fiber via @remotion/three): a crystal "truth object"
 * on a dark reflective stage, moving camera, volumetric-looking light, dust,
 * a light-ring countdown, a shatter (MYTH) or golden bloom (FACT) at the verdict.
 * HTML on top: letterbox, film grain, vignette, elegant captions.
 * Same timeline.json as MythShort (made by make_myth_short.py with TIMELINE_OUT).
 */
import React, { useMemo } from "react";
import { Audio } from "@remotion/media";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { AbsoluteFill, Easing, interpolate, random, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Segment, Timeline } from "./types";

export const W = 1080;
export const H = 1920;
const UR = "NotoNastaliq, serif";
const EN = "Montserrat, sans-serif";
const RED = "#ff3b3b";
const GREEN = "#3ddc84";
const GOLD = "#ffc46b";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const io = Easing.inOut(Easing.cubic);
const out = Easing.out(Easing.cubic);

type State = {
  t: number;
  seg: Segment;
  idx: number;
  tl: number; // time inside segment
  verdict: "myth" | "fact" | null; // active verdict (explain segment)
  vt: number; // time since verdict hit (-1 when none)
  count: number; // countdown progress 0..1 during suspense (claim), else -1
};

const getState = (tl: Timeline, t: number): State => {
  const segs = tl.segments;
  let idx = segs.length - 1;
  for (let i = 0; i < segs.length; i++) {
    if (t < segs[i].start + segs[i].dur) {
      idx = i;
      break;
    }
  }
  const seg = segs[idx];
  const local = t - seg.start;
  const verdict = seg.kind === "explain" ? (seg.verdict ?? null) : null;
  const susStart = seg.dur - tl.suspense;
  const count = seg.kind === "claim" && local >= susStart ? (local - susStart) / tl.suspense : -1;
  return { t, seg, idx, tl: local, verdict, vt: verdict ? local : -1, count };
};

// ------------------------------------------------------------------ 3D scene
const SHARDS = 26;

// studio reflections for the crystal (procedural, no downloads)
const Env: React.FC = () => {
  const { gl, scene } = useThree();
  useMemo(() => {
    const pm = new THREE.PMREMGenerator(gl);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
  }, [gl, scene]);
  return null;
};

const Crystal: React.FC<{ s: State }> = ({ s }) => {
  const shards = useMemo(
    () =>
      new Array(SHARDS).fill(0).map((_, i) => {
        const dir = new THREE.Vector3(random(`dx${i}`) - 0.5, random(`dy${i}`) - 0.35, random(`dz${i}`) - 0.5).normalize();
        return { dir, sp: 1.2 + random(`sp${i}`) * 2.2, rot: random(`r${i}`) * 6, size: 0.12 + random(`sz${i}`) * 0.22 };
      }),
    [],
  );
  const { t, verdict, vt, count } = s;
  const shatter = verdict === "myth" ? interpolate(vt, [0, 1.6], [0, 1], { ...clamp, easing: out }) : 0;
  const reform = verdict === "myth" ? interpolate(s.tl, [s.seg.dur - 0.7, s.seg.dur], [0, 1], { ...clamp, easing: io }) : 0;
  const bloom = verdict === "fact" ? interpolate(vt, [0, 0.25, 2.5], [0, 1, 0.55], clamp) : 0;
  const pulse = count >= 0 ? 1 + 0.06 * Math.sin(count * Math.PI * 6) : 1;
  const whole = verdict === "myth" ? Math.max(reform, vt < 0.02 ? 1 : 0) : 1;
  const col = verdict === "myth" ? RED : verdict === "fact" ? GOLD : "#8fc3ff";
  return (
    <group position={[0, 1.25, 0]} rotation={[0.15 * Math.sin(t * 0.4), t * 0.45, 0]}>
      {whole > 0.01 && (
        <mesh scale={0.82 * pulse * (verdict === "myth" ? whole : 1)}>
          <octahedronGeometry args={[1, 0]} />
          <meshPhysicalMaterial
            color={col}
            emissive={col}
            emissiveIntensity={0.04 + bloom * 0.9 + (count >= 0 ? count * 0.35 : 0)}
            metalness={0.65}
            roughness={0.12}
            clearcoat={1}
            clearcoatRoughness={0.05}
            iridescence={verdict ? 0.2 : 0.8}
            iridescenceIOR={1.6}
            envMapIntensity={0.9}
            flatShading
          />
        </mesh>
      )}
      {verdict === "myth" &&
        reform < 0.99 &&
        shards.map((sh, i) => {
          const d = shatter * sh.sp * (1 - reform);
          return (
            <mesh
              key={i}
              position={[sh.dir.x * d, sh.dir.y * d - shatter * shatter * 0.6, sh.dir.z * d]}
              rotation={[sh.rot + shatter * 4, sh.rot * 2 + shatter * 3, 0]}
              scale={sh.size * (1 - reform)}
            >
              <tetrahedronGeometry args={[1, 0]} />
              <meshStandardMaterial color={RED} emissive={RED} emissiveIntensity={0.5} metalness={0.8} roughness={0.15} flatShading />
            </mesh>
          );
        })}
      {/* inner glow core */}
      <mesh scale={0.3 + bloom * 0.25}>
        <icosahedronGeometry args={[1, 1]} />
        <meshBasicMaterial color={col} transparent opacity={(0.25 + bloom * 0.5) * (verdict === "myth" ? reform : 1)} />
      </mesh>
    </group>
  );
};

const CountRing: React.FC<{ s: State }> = ({ s }) => {
  const { count, verdict, vt } = s;
  const grow = verdict === "fact" ? interpolate(vt, [0, 1.2], [1, 2.4], { ...clamp, easing: out }) : 1;
  const fade = verdict === "fact" ? interpolate(vt, [0, 1.2], [1, 0], clamp) : 1;
  if (count < 0 && verdict !== "fact") return null;
  const arc = verdict === "fact" ? Math.PI * 2 : Math.max(0.001, count * Math.PI * 2);
  const col = verdict === "fact" ? GOLD : "#ffffff";
  return (
    <mesh position={[0, 1.25, 0]} rotation={[0, 0, Math.PI / 2]} scale={grow}>
      <torusGeometry args={[1.45, 0.02, 8, 160, arc]} />
      <meshBasicMaterial color={col} transparent opacity={0.9 * fade} />
    </mesh>
  );
};

const Dust: React.FC<{ t: number; seed: number }> = ({ t, seed }) => {
  const pts = useMemo(
    () =>
      new Array(140).fill(0).map((_, i) => ({
        x: (random(`px${seed}${i}`) - 0.5) * 9,
        y: random(`py${seed}${i}`) * 6 - 0.5,
        z: (random(`pz${seed}${i}`) - 0.5) * 7 - 1,
        sp: 0.05 + random(`ps${seed}${i}`) * 0.15,
        r: 0.008 + random(`pr${seed}${i}`) * 0.018,
        ph: random(`pp${seed}${i}`) * 6.28,
      })),
    [seed],
  );
  return (
    <group>
      {pts.map((p, i) => (
        <mesh key={i} position={[p.x + Math.sin(t * 0.3 + p.ph) * 0.3, ((p.y + t * p.sp) % 6) - 0.5, p.z]}>
          <sphereGeometry args={[p.r, 6, 6]} />
          <meshBasicMaterial color="#ffe2b8" transparent opacity={0.35 + 0.35 * Math.sin(t * 1.5 + p.ph)} />
        </mesh>
      ))}
    </group>
  );
};

const Beams: React.FC<{ t: number; col: string }> = ({ t, col }) => (
  <group position={[0, 4.5, -2.5]}>
    {[-1.6, 0, 1.6].map((x, i) => (
      <mesh key={i} position={[x * 0.9, -2.2, 0]} rotation={[0, 0, x * 0.12 + Math.sin(t * 0.3 + i) * 0.03]}>
        <coneGeometry args={[1.1, 6.5, 32, 1, true]} />
        <meshBasicMaterial color={col} transparent opacity={0.035} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
    ))}
  </group>
);

const Scene: React.FC<{ tl: Timeline; s: State }> = ({ tl, s }) => {
  const { t, verdict, vt } = s;
  // light colour: warm/teal neutral, red for myth, gold+green for fact
  const key = verdict === "myth" ? RED : verdict === "fact" ? GOLD : "#ffb36b";
  const rim = verdict === "myth" ? "#ff6a3d" : verdict === "fact" ? GREEN : "#3fb7ff";
  const flash = vt >= 0 ? interpolate(vt, [0, 0.08, 0.5], [0, 1, 0], clamp) : 0;
  return (
    <>
      <color attach="background" args={["#05060a"]} />
      <fog attach="fog" args={["#05060a", 7, 13]} />
      <Env />
      <ambientLight intensity={0.15} />
      <spotLight position={[3, 6, 3]} angle={0.5} penumbra={0.8} intensity={60 + flash * 200} color={key} />
      <pointLight position={[-3, 2, -2]} intensity={25} color={rim} />
      <pointLight position={[0, 1.2, 2.5]} intensity={6 + flash * 60} color={key} />
      <Crystal s={s} />
      <CountRing s={s} />
      <Beams t={t} col={key} />
      <Dust t={t} seed={tl.seed} />
      {/* glossy floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.4, 0]}>
        <circleGeometry args={[40, 64]} />
        <meshStandardMaterial color="#0b0d12" metalness={0.9} roughness={0.35} />
      </mesh>
    </>
  );
};

// ------------------------------------------------------------------ 2D overlays
const chunkWords = (words: string[]) => {
  const chunks: number[][] = [];
  let cur: number[] = [];
  let len = 0;
  words.forEach((w, i) => {
    if (cur.length && (cur.length >= 4 || len + w.length > 20)) {
      chunks.push(cur);
      cur = [];
      len = 0;
    }
    cur.push(i);
    len += w.length;
    if ("۔!؟?،:".includes(w[w.length - 1])) {
      chunks.push(cur);
      cur = [];
      len = 0;
    }
  });
  if (cur.length) chunks.push(cur);
  return chunks;
};

const Caption: React.FC<{ seg: Segment; tl: number; y: number; size?: number }> = ({ seg, tl, y, size = 92 }) => {
  const words = useMemo(() => seg.text.split(/\s+/).filter(Boolean), [seg.text]);
  const chunks = useMemo(() => chunkWords(words), [words]);
  let active = -1;
  seg.wt.forEach((w, i) => {
    if (tl >= w - 0.03) active = i;
  });
  if (active < 0) return null;
  const ci = chunks.findIndex((c) => c.includes(active));
  const chunk = chunks[ci];
  const t0 = seg.wt[chunk[0]];
  const k = interpolate(tl - t0, [0, 0.35], [0, 1], { ...clamp, easing: out });
  return (
    <div
      style={{
        position: "absolute",
        left: 60,
        right: 60,
        top: y,
        direction: "rtl",
        textAlign: "center",
        fontFamily: UR,
        fontSize: size,
        lineHeight: 1.9,
        color: "white",
        opacity: k,
        filter: `blur(${(1 - k) * 8}px)`,
        transform: `translateY(${(1 - k) * 24}px)`,
        textShadow: "0 0 30px rgba(0,0,0,0.9), 0 4px 12px rgba(0,0,0,0.8)",
      }}
    >
      {chunk.map((i) => (
        <span
          key={i}
          style={{
            color: i === active ? GOLD : i < active ? "white" : "rgba(255,255,255,0.55)",
            textShadow: i === active ? `0 0 28px ${GOLD}aa, 0 4px 12px rgba(0,0,0,0.8)` : undefined,
          }}
        >
          {words[i]}{" "}
        </span>
      ))}
    </div>
  );
};

const Label: React.FC<{ text: string; y: number; op: number; size?: number; color?: string; spacing?: number; weight?: number }> = ({
  text,
  y,
  op,
  size = 34,
  color = "rgba(255,255,255,0.85)",
  spacing = 14,
  weight = 300,
}) => (
  <div
    style={{
      position: "absolute",
      top: y,
      width: "100%",
      textAlign: "center",
      fontFamily: EN,
      fontWeight: weight,
      fontSize: size,
      letterSpacing: spacing,
      color,
      opacity: op,
      paddingLeft: spacing,
    }}
  >
    {text}
  </div>
);

const Verdict: React.FC<{ v: "myth" | "fact"; vt: number }> = ({ v, vt }) => {
  const col = v === "myth" ? RED : GREEN;
  const k = interpolate(vt, [0, 0.35], [0, 1], { ...clamp, easing: out });
  const spread = interpolate(vt, [0, 0.6], [60, 22], { ...clamp, easing: out });
  const line = interpolate(vt, [0.1, 0.7], [0, 1], { ...clamp, easing: out });
  return (
    <>
      <div
        style={{
          position: "absolute",
          top: 1190,
          width: "100%",
          textAlign: "center",
          fontFamily: EN,
          fontWeight: 800,
          fontSize: 150,
          letterSpacing: spread,
          paddingLeft: spread,
          color: col,
          opacity: k,
          transform: `scale(${1.25 - 0.25 * k})`,
          textShadow: `0 0 50px ${col}99, 0 0 120px ${col}55`,
        }}
      >
        {v === "myth" ? "MYTH" : "FACT"}
      </div>
      <div style={{ position: "absolute", top: 1385, left: W / 2 - 260 * line, width: 520 * line, height: 3, background: col, boxShadow: `0 0 20px ${col}` }} />
    </>
  );
};

const Grain: React.FC<{ frame: number }> = ({ frame }) => (
  <svg width={W} height={H} style={{ position: "absolute", inset: 0, opacity: 0.11, mixBlendMode: "overlay" }}>
    <filter id="g">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={frame % 50} stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>
    <rect width="100%" height="100%" filter="url(#g)" />
  </svg>
);

// ------------------------------------------------------------------ composition
const BAR = 120;

export const CinemaShort: React.FC<{ timeline: Timeline; audio: string }> = ({ timeline, audio }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const s = getState(timeline, t);
  const { seg } = s;
  const segIn = interpolate(s.tl, [0, 0.45], [0, 1], { ...clamp, easing: out });
  const endFade = interpolate(t, [timeline.total - 0.6, timeline.total], [1, 0], clamp);
  const introFade = interpolate(t, [0, 0.6], [0, 1], clamp);
  const flash = s.vt >= 0 ? interpolate(s.vt, [0, 0.06, 0.35], [0, 0.55, 0], clamp) : 0;
  const n = seg.n ?? 3;
  const showVerdict = s.verdict && s.vt >= 0;
  const countNum = s.count >= 0 ? 3 - Math.min(2, Math.floor(s.count * 3)) : 0;
  const countK = s.count >= 0 ? (s.count * 3) % 1 : 0;

  return (
    <AbsoluteFill style={{ background: "#05060a" }}>
      <Audio src={staticFile(audio)} />
      <AbsoluteFill style={{ opacity: introFade * endFade }}>
        <ThreeCanvas width={W} height={H} camera={{ fov: 42, position: [0, 1.9, 6.8] }}>
          <CamUpdate s={s} />
          <Scene tl={timeline} s={s} />
        </ThreeCanvas>
      </AbsoluteFill>

      {/* grade: teal shadows / warm highlights + vignette */}
      <AbsoluteFill
        style={{
          background: "radial-gradient(ellipse at 50% 42%, rgba(0,0,0,0) 35%, rgba(0,0,0,0.75) 100%)",
        }}
      />
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,60,80,0.18), rgba(255,140,60,0.06) 60%, rgba(0,0,0,0.2))", mixBlendMode: "soft-light" }} />

      {/* text */}
      <AbsoluteFill style={{ opacity: endFade }}>
        {seg.kind === "hook" && (
          <>
            <Label text="BRIGHT LIFE" y={250} op={segIn} size={30} spacing={18} />
            <Label text="MYTH  or  FACT" y={1230} op={segIn} size={96} spacing={interpolate(s.tl, [0, 3], [40, 18], clamp)} weight={200} color="white" />
            <Caption seg={seg} tl={s.tl} y={1400} />
          </>
        )}
        {seg.kind === "claim" && (
          <>
            <Label text={`BELIEF  0${(seg.item ?? 0) + 1} / 0${n}`} y={250} op={segIn} size={30} spacing={14} />
            <Caption seg={seg} tl={s.tl} y={1320} size={96} />
            {s.count >= 0 && (
              <div
                style={{
                  position: "absolute",
                  top: 560,
                  width: "100%",
                  textAlign: "center",
                  fontFamily: EN,
                  fontWeight: 200,
                  fontSize: 260,
                  color: "white",
                  opacity: 1 - countK * 0.7,
                  transform: `scale(${1.3 - countK * 0.3})`,
                  textShadow: "0 0 40px rgba(255,255,255,0.6)",
                }}
              >
                {countNum}
              </div>
            )}
          </>
        )}
        {seg.kind === "explain" && showVerdict && (
          <>
            <Label text={`BELIEF  0${(seg.item ?? 0) + 1} / 0${n}`} y={250} op={0.7} size={30} spacing={14} />
            <Verdict v={s.verdict!} vt={s.vt} />
            <AbsoluteFill style={{ opacity: interpolate(s.vt, [0.6, 1.0], [0, 1], clamp) }}>
              <Caption seg={seg} tl={s.tl} y={1430} size={80} />
            </AbsoluteFill>
          </>
        )}
        {seg.kind === "cta" && (
          <>
            <Label text="BRIGHT LIFE" y={250} op={segIn} size={30} spacing={18} />
            <Caption seg={seg} tl={s.tl} y={1300} size={88} />
            <div
              style={{
                position: "absolute",
                bottom: BAR + 40,
                left: 80,
                right: 80,
                textAlign: "center",
                direction: "rtl",
                fontFamily: UR,
                fontSize: 30,
                lineHeight: 1.8,
                color: "rgba(255,255,255,0.7)",
                opacity: segIn,
              }}
            >
              {timeline.disclaimer}
            </div>
          </>
        )}
      </AbsoluteFill>

      <AbsoluteFill style={{ background: "white", opacity: flash, mixBlendMode: "screen" }} />
      <Grain frame={frame} />

      {/* letterbox + progress + handle */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: BAR, background: "black" }} />
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: BAR, background: "black" }} />
      <div style={{ position: "absolute", top: BAR, left: 0, height: 3, width: (W * t) / timeline.total, background: `linear-gradient(90deg, ${GOLD}, #ff8a3d)` }} />
      <div
        style={{
          position: "absolute",
          bottom: 0,
          height: BAR,
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: EN,
          fontWeight: 400,
          fontSize: 28,
          letterSpacing: 8,
          color: "rgba(255,255,255,0.6)",
        }}
      >
        {timeline.handle}
      </div>
    </AbsoluteFill>
  );
};

// camera driven every frame (R3F default camera)
const CamUpdate: React.FC<{ s: State }> = ({ s }) => {
  const camera = useThree((st) => st.camera);
  const { t, vt, seg } = s;
  const orbit = Math.sin(t * 0.12) * 0.6;
  const dolly = seg.kind === "claim" ? interpolate(s.tl, [0, seg.dur], [7.4, 5.4], { ...clamp, easing: io }) : seg.kind === "explain" ? 6.4 : 7.0;
  const shake = vt >= 0 ? interpolate(vt, [0, 0.5], [0.09, 0], clamp) : 0;
  camera.position.set(Math.sin(orbit) * dolly + Math.sin(t * 40) * shake, 2.0 + Math.sin(t * 0.25) * 0.2 + Math.cos(t * 37) * shake, Math.cos(orbit) * dolly);
  camera.lookAt(0, 0.55, 0);
  camera.updateProjectionMatrix();
  return null;
};

