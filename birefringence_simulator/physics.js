/**
 * physics.js - 雙折射與偏振光干涉物理計算引擎
 * 
 * 物理原理：
 * 1. 起偏片 (Polarizer P1, 角度 θ1) 將入射自然光變為線偏振光。
 * 2. 雙折射透明膠帶 (慢軸角度 θtape, 延遲量 Γ = Δn * d)：
 *    - 膠帶光軸與起偏方向夾角 ϕ = θtape - θ1
 *    - 入射光分解為沿快軸與慢軸垂直振動的兩分量。
 *    - 對於特定波長 λ，通過膠帶後的相位差為 δ(λ) = 2π * Γ / λ = 2π * (Δn * d) / λ
 * 3. 檢偏片 (Analyzer P2, 角度 θ2)：
 *    - 檢偏片與起偏片夾角 α = θ2 - θ1
 *    - 穿出膠帶後的電場在檢偏片透振方向上投影並發生干涉。
 *    - 任意角度下單色光穿透率公式 (由瓊斯矩陣嚴格推導)：
 *      T(λ) = cos²(α) * cos²(δ(λ)/2) + sin²(δ(λ)/2) * cos²(2ϕ - α)
 *      
 *      特別情況驗證：
 *      - 無樣品 (δ=0): T = cos²(α) (馬呂斯定律 Malus's Law)
 *      - 正交偏振片 (α = 90°): T = sin²(2ϕ) * sin²(δ(λ)/2)
 *      - 平行偏振片 (α = 0°): T = 1 - sin²(2ϕ) * sin²(δ(λ)/2)
 *      - 當 ϕ = 45° 且 α = 90° 時，干涉最明顯：T(λ) = sin²(π * Γ / λ)
 * 4. 白光顯色：
 *    - 對可見光譜 (380nm ~ 750nm) 進行 CIE 1931 色度匹配積分，轉換為真實 sRGB 色彩。
 */

// 單層膠帶典型光程差 (Optical Path Difference, OPD)，約 280 nm
// Cellophane / BOPP 膠帶單層厚度約 40~50 um, Δn 約 0.006~0.007，Γ ≈ 280 nm
export const DEFAULT_TAPE_OPD_PER_LAYER = 280; // nm

/**
 * 計算指定光程差、起偏角、檢偏角、光軸角度下的單色光穿透率
 * @param {number} wavelength - 光波長 (nm)
 * @param {number} opd - 總光程差 (nm), 即 Δn * d
 * @param {number} theta1 - 起偏片角度 (rad)
 * @param {number} theta2 - 檢偏片角度 (rad)
 * @param {number} thetaTape - 膠帶光軸(慢軸)角度 (rad)
 * @returns {number} 穿透率 T ∈ [0, 1]
 */
export function calculateTransmission(wavelength, opd, theta1, theta2, thetaTape) {
  if (wavelength <= 0) return 0;
  
  const alpha = theta2 - theta1;
  const phi = thetaTape - theta1;
  const delta = (2 * Math.PI * opd) / wavelength;
  
  const halfDelta = delta / 2;
  const term1 = Math.cos(alpha) * Math.cos(halfDelta);
  const term2 = Math.sin(halfDelta) * Math.cos(2 * phi - alpha);
  
  const T = term1 * term1 + term2 * term2;
  return Math.max(0, Math.min(1, T));
}

/**
 * 簡易高斯函數，用於解析擬合 CIE 1931 色度匹配函數 (Wyman et al. 2013)
 */
function gaussian(x, mu, sigma1, sigma2) {
  const d = x - mu;
  const s = d < 0 ? sigma1 : sigma2;
  return Math.exp(-0.5 * (d / s) * (d / s));
}

/**
 * 計算波長 λ 的 CIE 1931 xyz 匹配值
 */
export function wavelengthToXYZ(lambda) {
  const x = 1.056 * gaussian(lambda, 599.8, 37.9, 31.0)
          + 0.362 * gaussian(lambda, 442.0, 16.0, 26.7)
          - 0.065 * gaussian(lambda, 501.1, 20.4, 26.2);

  const y = 0.821 * gaussian(lambda, 568.8, 46.9, 40.5)
          + 0.286 * gaussian(lambda, 530.9, 16.3, 31.1);

  const z = 1.217 * gaussian(lambda, 437.0, 11.8, 36.0)
          + 0.681 * gaussian(lambda, 459.0, 26.0, 13.8);

  return { x: Math.max(0, x), y: Math.max(0, y), z: Math.max(0, z) };
}

/**
 * 單色光純波長轉 RGB (包含視感衰減)，用於光源或單色標記
 */
export function pureWavelengthToRGB(lambda) {
  const xyz = wavelengthToXYZ(lambda);
  const rgb = xyzToSRGB(xyz.x, xyz.y, xyz.z);
  return rgb;
}

/**
 * XYZ 轉換為 sRGB 色彩空間 (含 Gamma 校正)
 */
export function xyzToSRGB(X, Y, Z) {
  // sRGB 變換矩陣 (D65 白平衡基準)
  let r =  3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z;
  let g = -0.9692660 * X + 1.8760108 * Y + 0.0415560 * Z;
  let b =  0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z;

  // Gamma 校正
  const gamma = (c) => {
    c = Math.max(0, Math.min(1, c));
    return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1.0 / 2.4) - 0.055;
  };

  return {
    r: Math.round(gamma(r) * 255),
    g: Math.round(gamma(g) * 255),
    b: Math.round(gamma(b) * 255)
  };
}

/**
 * 預計算白光在完全穿透時的 Y 參考值 (用於正規化亮度)
 */
let whiteYNorm = null;
function getWhiteYNorm() {
  if (whiteYNorm !== null) return whiteYNorm;
  let Y = 0;
  for (let lambda = 380; lambda <= 740; lambda += 5) {
    const xyz = wavelengthToXYZ(lambda);
    Y += xyz.y;
  }
  whiteYNorm = Y;
  return whiteYNorm;
}

/**
 * 根據光程差與角度計算白光穿透後的合成真實干涉顏色
 * @param {number} opd - 總光程差 (nm)
 * @param {number} theta1 - 起偏片角度 (rad)
 * @param {number} theta2 - 檢偏片角度 (rad)
 * @param {number} thetaTape - 膠帶角度 (rad)
 * @returns {{r: number, g: number, b: number, hex: string, transmissionSpectrum: number[]}}
 */
export function calculateInterferenceColor(opd, theta1, theta2, thetaTape) {
  let X = 0, Y = 0, Z = 0;
  const spectrum = [];
  const startW = 380;
  const endW = 740;
  const step = 5;

  for (let lambda = startW; lambda <= endW; lambda += step) {
    const T = calculateTransmission(lambda, opd, theta1, theta2, thetaTape);
    spectrum.push({ lambda, T });
    const xyz = wavelengthToXYZ(lambda);
    X += T * xyz.x;
    Y += T * xyz.y;
    Z += T * xyz.z;
  }

  const norm = getWhiteYNorm();
  X /= norm;
  Y /= norm;
  Z /= norm;

  const rgb = xyzToSRGB(X, Y, Z);
  const hex = `#${((1 << 24) + (rgb.r << 16) + (rgb.g << 8) + rgb.b).toString(16).slice(1)}`;

  return {
    r: rgb.r,
    g: rgb.g,
    b: rgb.b,
    hex,
    spectrum
  };
}

/**
 * 計算單色光照射下的穿透強度與合成色彩
 */
export function calculateMonochromaticResult(wavelength, opd, theta1, theta2, thetaTape) {
  const T = calculateTransmission(wavelength, opd, theta1, theta2, thetaTape);
  const baseRGB = pureWavelengthToRGB(wavelength);
  const r = Math.round(baseRGB.r * T);
  const g = Math.round(baseRGB.g * T);
  const b = Math.round(baseRGB.b * T);
  const hex = `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;

  return {
    T,
    r,
    g,
    b,
    hex
  };
}

