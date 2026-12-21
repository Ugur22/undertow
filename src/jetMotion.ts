const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))

export interface JetPose {
  readonly roll: number
  readonly pitch: number
  readonly yaw: number
  readonly scaleX: number
  readonly scaleY: number
  readonly wingSkewY: number
  readonly leftWingScale: number
  readonly rightWingScale: number
  readonly bodyDx: number
  readonly bodyDy: number
  readonly canopyDx: number
  readonly canopyDy: number
  readonly finTipDx: number
  readonly finTipDy: number
  readonly throttle: number
  readonly vapor: number
  readonly shadowDx: number
  readonly shadowDy: number
  readonly shadowAlpha: number
}

function stepSpring(value: number, velocity: number, target: number, omega: number, zeta: number, dt: number): [number, number] {
  const steps = Math.max(1, Math.ceil(dt * 120))
  const h = dt / steps
  let x = value
  let v = velocity
  for (let i = 0; i < steps; i++) {
    const accel = omega * omega * (target - x) - 2 * zeta * omega * v
    v += accel * h
    x += v * h
  }
  return [x, v]
}

export class JetAttitude {
  roll = 0
  pitch = 0
  yaw = 0
  private rollVel = 0
  private pitchVel = 0
  private yawVel = 0

  reset() {
    this.roll = this.pitch = this.yaw = 0
    this.rollVel = this.pitchVel = this.yawVel = 0
  }

  update(vx: number, vy: number, dt: number, reducedMotion = false) {
    if (dt <= 0) return
    const targetRoll = clamp(vx, -1, 1)
    const targetPitch = clamp(vy, -1, 1)
    // Heading turns noticeably into lateral movement and opens slightly wider during a pull-back combat flare.
    const flareBoost = 1 + 0.22 * Math.max(0, targetPitch) - 0.08 * Math.max(0, -targetPitch)
    const targetYaw = targetRoll * 0.27 * flareBoost

    if (reducedMotion) {
      const kRoll = 1 - Math.exp(-14 * dt)
      const kPitch = 1 - Math.exp(-12 * dt)
      this.roll += (targetRoll * 0.7 - this.roll) * kRoll
      this.pitch += (targetPitch * 0.7 - this.pitch) * kPitch
      this.yaw += (targetYaw * 0.65 - this.yaw) * kRoll
      this.rollVel = this.pitchVel = this.yawVel = 0
      return
    }

    ;[this.roll, this.rollVel] = stepSpring(this.roll, this.rollVel, targetRoll, 15.5, 0.78, dt)
    ;[this.pitch, this.pitchVel] = stepSpring(this.pitch, this.pitchVel, targetPitch, 13.5, 0.86, dt)
    ;[this.yaw, this.yawVel] = stepSpring(this.yaw, this.yawVel, targetYaw, 16, 0.82, dt)
    this.roll = clamp(this.roll, -1.15, 1.15)
    this.pitch = clamp(this.pitch, -1.15, 1.15)
    this.yaw = clamp(this.yaw, -0.4, 0.4)
  }

  pose(): JetPose {
    const { roll, pitch, yaw } = this
    const rollAngle = roll * 0.68
    const altScale = 1 - pitch * 0.042
    const pitchSpread = 1 + Math.max(0, pitch) * 0.055 - Math.max(0, -pitch) * 0.025
    const scaleX = 1.13 * Math.cos(rollAngle) * altScale * pitchSpread
    const pitchLength = pitch < 0 ? 1 - pitch * 0.055 : Math.cos(pitch * 0.66)
    const scaleY = 1.12 * altScale * pitchLength
    const throttle = clamp(1 - pitch * 0.82, 0.36, 1.88)
    const gLoad = Math.hypot(roll, Math.max(0, pitch) * 1.05)
    const vapor = clamp((gLoad - 0.38) / 0.62, 0, 1)

    return {
      roll,
      pitch,
      yaw,
      scaleX,
      scaleY,
      wingSkewY: roll * 0.105,
      leftWingScale: 1 + roll * 0.15,
      rightWingScale: 1 - roll * 0.15,
      bodyDx: roll * 2.1,
      bodyDy: pitch * 1.5,
      canopyDx: roll * 4.2,
      canopyDy: pitch * 3.6,
      finTipDx: roll * 7.8,
      finTipDy: pitch * 5.8,
      throttle,
      vapor,
      shadowDx: -24 + pitch * 4.5 + roll * 4.5,
      shadowDy: -33 + pitch * 6.5,
      shadowAlpha: clamp(0.38 + pitch * 0.05, 0.3, 0.45),
    }
  }
}

export function jetWingPoint(pose: JetPose, playerX: number, playerY: number, localX: number, localY: number) {
  const wingScale = localX < 0 ? pose.leftWingScale : localX > 0 ? pose.rightWingScale : 1
  const ox = localX * wingScale
  const oy = localY + localX * pose.wingSkewY
  const sx = ox * pose.scaleX
  const sy = oy * pose.scaleY
  const cos = Math.cos(pose.yaw)
  const sin = Math.sin(pose.yaw)
  return {
    x: playerX + sx * cos - sy * sin,
    y: playerY + sx * sin + sy * cos,
  }
}

export function jetBodyPoint(pose: JetPose, playerX: number, playerY: number, localX: number, localY: number) {
  const sx = (localX + pose.bodyDx) * pose.scaleX
  const sy = (localY + pose.bodyDy) * pose.scaleY
  const cos = Math.cos(pose.yaw)
  const sin = Math.sin(pose.yaw)
  return {
    x: playerX + sx * cos - sy * sin,
    y: playerY + sx * sin + sy * cos,
  }
}
