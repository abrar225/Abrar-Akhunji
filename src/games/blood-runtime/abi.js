/** Binary frame ABI shared verbatim with blood-games/engine/abi.blood. */
export const FRAME_MAGIC = 0x424c4447; // "BLDG"
export const ABI_VERSION = 2;

export const VERTEX_STRIDE = 40; // pos(3f) + normal(3f) + uv(2f) + color(3u8) + layer(u8) + mat(4u8)
export const INSTANCE_STRIDE = 96; // model(16f) + tint(4f) + params(4f)
export const INSTANCE_FLOATS = 24;
export const DRAW_CMD_WORDS = 12; // 48 bytes
export const LIGHT_FLOATS = 12; // 48 bytes
export const CAMERA_GLOBALS_FLOATS = 128; // std140 block "Frame": 4 mat4, 10 vec4, far shadow mat4, probe, misc
export const HEADER_WORDS = 24; // 96 bytes
export const BONE_TEXELS = 64; // width of the bone texture: 21 bones of three rows each

/** Order of the GLSL sources in blood-games/engine/shaders.blood. */
export const SHADER_SOURCES = [
  'common', 'pbrVs', 'pbrFs', 'skyVs', 'skyFs', 'oceanVs', 'oceanFs', 'fogVs', 'fogFs', 'particleVs', 'particleFs',
  'holoVs', 'holoFs', 'shadowVs', 'shadowFs', 'quadVs', 'brightFs', 'blurFs', 'compositeFs', 'bakeFs',
  'terrainFs', 'grassVs', 'grassFs', 'aoFs', 'scales',
];

export const SHADER = {
  PBR: 0,
  SKY: 1,
  OCEAN: 2,
  FOG_WALL: 3,
  PARTICLE: 4,
  DECAL: 5,
  HOLO: 6,
  GLASS: 7,
  SHADOW_ONLY: 8,
  TERRAIN: 9,
  GRASS: 10,
  SKIN: 11,
};

export const TEX_FMT = {
  RGBA8_SRGB: 0,
  RGBA8_LINEAR: 1,
  R32F_LINEAR: 2,
};

export const TEX_FLAG = {
  REPEAT: 1,
  MIPMAP: 2,
  NEAREST: 4,
};

export const DRAW_FLAG = {
  CAST_SHADOW: 1 << 0,
  RECEIVE_SHADOW: 1 << 1,
  ALPHA_BLEND: 1 << 2,
  ADDITIVE: 1 << 3,
  DEPTH_WRITE_OFF: 1 << 4,
  DOUBLE_SIDED: 1 << 5,
  USE_VERTEX_COLOR: 1 << 6,
  TONE_UNMAPPED: 1 << 7,
  FOG_OFF: 1 << 8,
  USE_TERRAIN_DEPTH: 1 << 9,
  CLEARCOAT: 1 << 10,
  WIND_SWAY: 1 << 11,
  DYNAMIC: 1 << 12,
  TRIPLANAR: 1 << 13,
  LEAF: 1 << 14,
  NEAR_SHADOW: 1 << 15,
  FAR_SHADOW: 1 << 16,
  TEXTURED: 1 << 20, // set by the host when a draw has its own albedo texture
};

export const FRAME_FLAG = {
  CALM: 1 << 0,
  FOGGED: 1 << 1,
  BOOSTING: 1 << 2,
  SCOPED: 1 << 3,
  ORBIT: 1 << 4,
  SHADOWS: 1 << 5,
};

export const MAX_LIGHTS = 8;
export const NO_TEX = 0xffffffff;

export function decodeHeader(u32, f32, w) {
  return {
    magic: u32[w + 0],
    abiVersion: u32[w + 1],
    time: f32[w + 2],
    dt: f32[w + 3],
    flags: u32[w + 4],
    meshCount: u32[w + 5],
    texCount: u32[w + 6],
    drawCount: u32[w + 7],
    instanceCount: u32[w + 8],
    lightCount: Math.min(MAX_LIGHTS, u32[w + 9]),
    exposure: f32[w + 10],
    bloomThreshold: f32[w + 11],
    bloomIntensity: f32[w + 12],
    radialBlur: f32[w + 13],
    vignetteR: f32[w + 14],
    vignetteG: f32[w + 15],
    vignetteB: f32[w + 16],
    vignetteStrength: f32[w + 17],
    minimapW: u32[w + 18],
    minimapH: u32[w + 19],
    minimapDirty: u32[w + 20],
    worldGen: u32[w + 21], // bumps when anything that stands still changes: redo the far shadow and probe
    aoRadius: f32[w + 22],
    boneRows: u32[w + 23],
  };
}
