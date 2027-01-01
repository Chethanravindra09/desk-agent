// Draws the desktop character in real 3D. toy/model.vrm (an anime avatar, posed by code) is used if present,
// else toy/model.glb (with its own walk / idle / wave animations), else the built-in boy made from simple shapes.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm'
import { VRMAnimationLoaderPlugin, createVRMAnimationClip } from '@pixiv/three-vrm-animation'

const W = 170
const H = 215
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('pip'), alpha: true, antialias: true })
renderer.setPixelRatio(2)
renderer.setSize(W, H, false)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.15

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(24, W / H, 0.1, 50)
camera.position.set(0, 1.1, 5.2)
camera.lookAt(0, 0.96, 0)
scene.add(new THREE.HemisphereLight(0xffffff, 0x6b5a8a, 1.5))
const key = new THREE.DirectionalLight(0xfff1e0, 2.6)
key.position.set(2, 4, 5)
const rim = new THREE.DirectionalLight(0x9fb4ff, 1.6)
rim.position.set(-3, 2, -4)
scene.add(key, rim)
const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.22 }))
shadow.rotation.x = -Math.PI / 2
scene.add(shadow)

// his workplace: an office chair, a desk and a laptop on it, shown only while he sits
function deskProps() {
  const props = new THREE.Group()
  const add = (geometry, color, [x, y, z], parent = props, extra) => {
    const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra }))
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }
  const metal = { metalness: 0.5, roughness: 0.3 }
  // office chair: padded seat (top at 0.355) and back, gas column, five-spoke base on castors
  add(new THREE.BoxGeometry(0.44, 0.07, 0.42), 0x2f3440, [0, 0.32, -0.02])
  add(new THREE.BoxGeometry(0.4, 0.46, 0.06), 0x3b4252, [0, 0.67, -0.24]).rotation.x = -0.1
  add(new THREE.BoxGeometry(0.05, 0.2, 0.03), 0x22252d, [0, 0.42, -0.25])
  add(new THREE.CylinderGeometry(0.028, 0.028, 0.22), 0x9aa0aa, [0, 0.18, -0.02], props, metal)
  for (let k = 0; k < 5; k++) {
    const spoke = new THREE.Group()
    spoke.position.set(0, 0, -0.02)
    spoke.rotation.y = (k * Math.PI * 2) / 5
    props.add(spoke)
    add(new THREE.BoxGeometry(0.035, 0.03, 0.24), 0x22252d, [0, 0.075, 0.12], spoke)
    add(new THREE.SphereGeometry(0.035, 12, 8), 0x15171c, [0, 0.035, 0.24], spoke)
  }
  // open desk in front of him, with the laptop on it, screen towards him
  const desk = (props.desk = new THREE.Group())
  props.add(desk)
  add(new THREE.BoxGeometry(0.66, 0.035, 0.4), 0xc89b6a, [0, 0.62, 0.5], desk)
  for (const [x, z] of [[-0.3, 0.34], [0.3, 0.34], [-0.3, 0.66], [0.3, 0.66]]) add(new THREE.CylinderGeometry(0.018, 0.018, 0.6), 0x4a4f5c, [x, 0.3, z], desk, metal)
  const laptop = new THREE.Group()
  laptop.position.set(0, 0.64, 0.4)
  desk.add(laptop)
  add(new THREE.BoxGeometry(0.34, 0.022, 0.23), 0xc9ced6, [0, 0.011, 0.08], laptop, metal)
  const lid = new THREE.Group()
  lid.position.set(0, 0.022, 0.195)
  lid.rotation.x = 0.3
  laptop.add(lid)
  add(new THREE.BoxGeometry(0.34, 0.22, 0.016), 0xc9ced6, [0, 0.11, 0], lid, metal)
  add(new THREE.BoxGeometry(0.3, 0.18, 0.004), 0x9fd0ff, [0, 0.11, -0.01], lid, { emissive: 0x4f9dff, emissiveIntensity: 0.9 }) // screen
  return props
}

function builtInBoy() {
  const C = { skin: 0xf4c29b, hoodie: 0x26282e, hoodieDark: 0x191a1f, pants: 0x4d7fb8, shoe: 0xf4f4f6, sole: 0xcfd3da, hair: 0x2b1d14, tip: 0xe2b35c, dark: 0x16171b }
  const boy = new THREE.Group()
  const part = (geometry, color, parent, [x, y, z] = [0, 0, 0], scale, extra) => {
    const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra }))
    m.position.set(x, y, z)
    if (scale) m.scale.set(...scale)
    parent.add(m)
    return m
  }
  const joint = (x, y, parent = boy) => {
    const g = new THREE.Group()
    g.position.set(x, y, 0)
    parent.add(g)
    return g
  }
  const sphere = r => new THREE.SphereGeometry(r, 24, 16)

  const legs = [-1, 1].map(s => {
    const leg = joint(s * 0.12, 0.56)
    part(new THREE.CapsuleGeometry(0.09, 0.1, 6, 12), C.pants, leg, [0, -0.13, 0])
    const shin = joint(0, -0.26, leg) // knee
    part(new THREE.CapsuleGeometry(0.085, 0.1, 6, 12), C.pants, shin, [0, -0.1, 0])
    part(sphere(0.12), C.shoe, shin, [0, -0.24, 0.06], [0.95, 0.62, 1.5])
    part(sphere(0.12), C.sole, shin, [0, -0.28, 0.06], [0.97, 0.3, 1.52])
    part(new THREE.TorusGeometry(0.088, 0.016, 6, 16), 0x3f6a9c, shin, [0, -0.17, 0]).rotation.x = Math.PI / 2 // turned-up jeans cuff
    leg.shin = shin
    return leg
  })

  part(new THREE.CapsuleGeometry(0.21, 0.2, 8, 16), C.hoodie, boy, [0, 0.8, 0], [1, 1, 0.85])
  part(sphere(0.17), C.hoodieDark, boy, [0, 1.08, -0.13], [1.25, 0.8, 0.9]) // hood
  part(new THREE.CapsuleGeometry(0.05, 0.16, 4, 10), C.hoodieDark, boy, [0, 0.68, 0.165]).rotation.z = Math.PI / 2 // pocket
  for (const s of [-1, 1]) part(new THREE.CylinderGeometry(0.008, 0.008, 0.13), 0xffffff, boy, [s * 0.05, 0.96, 0.185])

  const arms = [-1, 1].map(s => {
    const arm = joint(s * 0.27, 1.0)
    part(new THREE.CapsuleGeometry(0.07, 0.26, 6, 12), C.hoodie, arm, [0, -0.2, 0])
    part(sphere(0.075), C.skin, arm, [0, -0.42, 0])
    return arm
  })

  const head = joint(0, 1.45)
  head.scale.setScalar(1.2) // big friendly head
  part(sphere(0.3), C.skin, head, [0, 0, 0], [1, 0.95, 0.95])
  for (const s of [-1, 1]) part(sphere(0.06), C.skin, head, [s * 0.29, -0.02, 0])
  part(new THREE.SphereGeometry(0.315, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), C.hair, head, [0, 0.02, 0]).rotation.x = -0.38
  // messy mop of hair: dark underneath and at the sides, blond clumps swept over the top and fringe
  const clumps = [
    [-0.21, 0.17, 0.04, 0], [0.21, 0.17, 0.04, 0], [-0.15, 0.2, -0.15, 0], [0.15, 0.2, -0.15, 0], [0, 0.22, -0.2, 0], [-0.27, 0.07, -0.03, 0], [0.27, 0.07, -0.03, 0],
    [-0.2, 0.2, 0.17, 0], [0.2, 0.2, 0.17, 0],
    [0, 0.31, 0.08, 1], [-0.12, 0.29, 0.11, 1], [0.12, 0.29, 0.11, 1], [0.02, 0.26, 0.22, 1], [-0.12, 0.24, 0.21, 1], [0.13, 0.24, 0.2, 1], [0.05, 0.34, -0.03, 1], [-0.07, 0.33, 0.0, 1],
  ]
  clumps.forEach(([x, y, z, blond], k) => {
    const clump = part(sphere(0.12), blond ? C.tip : C.hair, head, [x, y, z], [1, 0.62, 1.35], { roughness: 0.8 })
    clump.rotation.set(0.5 + ((k * 37) % 10) / 14, ((k * 53) % 10) / 6 - 0.8, x * 2.2)
  })
  const eyes = joint(0, 0, head)
  for (const s of [-1, 1]) {
    part(sphere(0.078), 0xffffff, eyes, [s * 0.115, 0, 0.245], [1, 1.1, 0.5], { roughness: 0.2 })
    part(sphere(0.044), 0x3f7fc4, eyes, [s * 0.115, 0, 0.278], [1, 1.1, 0.4], { roughness: 0.2 })
    part(sphere(0.022), 0x10131a, eyes, [s * 0.115, 0, 0.29], [1, 1.1, 0.4], { roughness: 0.2 })
    part(sphere(0.013), 0xffffff, eyes, [s * 0.115 + 0.018, 0.022, 0.296], null, { emissive: 0xffffff })
    part(new THREE.TorusGeometry(0.108, 0.019, 8, 28), C.dark, head, [s * 0.115, 0, 0.28], null, { metalness: 0.3 }) // glasses
    part(new THREE.CapsuleGeometry(0.014, 0.07, 4, 8), C.hair, head, [s * 0.115, 0.13, 0.262]).rotation.z = Math.PI / 2 + s * 0.18
    part(sphere(0.045), 0xff8f8f, head, [s * 0.19, -0.1, 0.215], [1, 0.7, 0.3], { transparent: true, opacity: 0.55 })
  }
  part(new THREE.CylinderGeometry(0.012, 0.012, 0.05), C.dark, head, [0, 0.01, 0.285]).rotation.z = Math.PI / 2
  part(sphere(0.03), 0xeab088, head, [0, -0.06, 0.29])
  part(new THREE.TorusGeometry(0.06, 0.014, 8, 16, Math.PI), 0x8a2f2f, head, [0, -0.115, 0.25]).rotation.z = Math.PI // smile

  // his corner desk set: a chair and a laptop on his lap, shown only while he sits
  const holder = new THREE.Group()
  const props = deskProps()
  holder.add(boy, props)

  let phase = 0
  let sit = 0 // 0 standing … 1 seated, eased so he sits down and gets up smoothly
  return {
    root: holder,
    update({ dt, now, moving, speed, busy, waving, idle, sitting, yaw }) {
      sit += ((sitting ? 1 : 0) - sit) * Math.min(1, dt * 6)
      phase += moving ? dt * 7.5 * speed : 0
      const swing = moving ? Math.sin(phase) : 0
      const stand = 1 - sit
      legs.forEach((leg, i) => {
        const dir = i ? -1 : 1
        leg.rotation.x = swing * 0.7 * dir * stand - (Math.PI / 2) * sit // thighs forward when seated
        leg.shin.rotation.x = Math.max(0, -swing * dir) * 0.6 * stand + (Math.PI / 2) * sit // knees bend
      })
      const typing = i => Math.sin(now / 70 + i * 2.1) * 0.09 * sit
      arms[0].rotation.set(-swing * 0.6 * stand - 1.0 * sit + typing(0), 0, -0.12 + 0.2 * sit)
      arms[1].rotation.set(swing * 0.6 * stand - 1.0 * sit + typing(1), 0, 0.12 - 0.2 * sit)
      if (waving) arms[1].rotation.set(0, 0, 2.5 + Math.sin(now / 90) * 0.35)
      boy.position.y = -0.115 * sit + (moving ? Math.abs(Math.cos(phase)) * 0.035 : busy ? Math.abs(Math.sin(now / 180)) * 0.05 : 0)
      boy.rotation.z = swing * 0.03
      holder.rotation.y = yaw
      props.visible = sit > 0.05
      props.scale.setScalar(Math.min(1, sit * 1.4))
      // looks down at the screen while typing, glancing up now and then
      const glance = sitting && now % 9000 < 1200
      head.rotation.set(busy ? -0.15 : sit * (glance ? -0.1 : 0.28), idle ? Math.sin(now / 900) * 0.5 : glance ? 0.5 : 0, busy ? 0.18 : 0)
      eyes.scale.y = now % 4200 < 130 ? 0.1 : 1 // blink
    },
  }
}

// Any rigged character works. Clips are matched by name: walk (or run), idle (or stand), wave (or greet / hello).
function modelActor(gltf) {
  const root = gltf.scene
  const box = new THREE.Box3().setFromObject(root)
  const scale = 1.7 / (box.max.y - box.min.y)
  root.scale.setScalar(scale)
  root.position.set(-((box.min.x + box.max.x) / 2) * scale, -box.min.y * scale, -((box.min.z + box.max.z) / 2) * scale)
  const holder = new THREE.Group()
  holder.add(root)
  const mixer = new THREE.AnimationMixer(root)
  const clip = re => gltf.animations.find(a => re.test(a.name))
  const action = c => c && mixer.clipAction(c)
  const acts = { walk: action(clip(/walk/i) ?? clip(/run/i)), idle: action(clip(/idle|stand/i)), wave: action(clip(/wave|greet|hello/i)), sit: action(clip(/sit|typing/i)) }
  let current
  return {
    root: holder,
    update({ dt, moving, speed, waving, sitting, yaw }) {
      const next = (moving ? acts.walk : (waving && acts.wave) || (sitting && acts.sit) || acts.idle) ?? null
      if (next !== current) {
        current?.fadeOut(0.2)
        next?.reset().fadeIn(0.2).play()
        current = next
      }
      mixer.update(dt * (moving ? speed : 1))
      holder.rotation.y = yaw
    },
  }
}

// A sculpted character with no skeleton, made of separately named parts (head, sleeves, legs, sneakers, hands, tablet).
// Each sleeve and leg is given a two-bone skeleton here (shoulder + elbow, hip + knee) so it can bend,
// and the limbs are then aimed along direction vectors: x = his left, y = up, z = the way he faces.
function partsActor(gltf) {
  const root = gltf.scene
  const box = new THREE.Box3().setFromObject(root)
  const scale = 1.7 / (box.max.y - box.min.y)
  root.scale.setScalar(scale)
  root.position.set(-((box.min.x + box.max.x) / 2) * scale, -box.min.y * scale, -((box.min.z + box.max.z) / 2) * scale)
  const boy = new THREE.Group()
  boy.add(root)
  const holder = new THREE.Group()
  const props = deskProps()
  holder.add(boy, props)
  holder.updateMatrixWorld(true)
  const find = re => {
    let hit
    root.traverse(o => (hit ??= re.test(o.name) ? o : undefined))
    return hit
  }
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  const smooth = (a, b, t) => THREE.MathUtils.smoothstep(t, a, b)

  // Turns one sculpted limb into a bendable one. `end` is the part at its far end (hand or sneaker).
  function limb(partRe, endRe, ...carried) {
    const part = find(partRe)
    const end = find(endRe)
    if (!part || !end) return null
    const far = new THREE.Box3().setFromObject(end).getCenter(V())
    const meshes = []
    part.traverse(o => o.isMesh && meshes.push(o))
    const geos = meshes.map(m => m.geometry.clone().applyMatrix4(m.matrixWorld))
    const points = geos.flatMap(g => Array.from({ length: g.attributes.position.count }, (_, k) => V().fromBufferAttribute(g.attributes.position, k)))
    const byDistance = [...points].sort((a, b) => a.distanceTo(far) - b.distanceTo(far))
    const centre = list => list.reduce((sum, v) => sum.add(v), V()).divideScalar(list.length)
    const n = Math.max(1, Math.floor(points.length * 0.08))
    const top = centre(byDistance.slice(-n)) // shoulder or hip: the end farthest from the hand or sneaker
    // wrist or ankle: the end farthest from that. (Not "nearest the sneaker": a turned-out sneaker would pull it sideways.)
    const tip = centre([...points].sort((a, b) => b.distanceTo(top) - a.distanceTo(top)).slice(0, n))
    const chord = tip.clone().sub(top)
    const along = v => v.clone().sub(top).dot(chord) / chord.lengthSq()
    const mid = centre(points.filter(v => Math.abs(along(v) - 0.5) < 0.07)) // elbow or knee
    const upper = new THREE.Bone()
    const lower = new THREE.Bone()
    upper.position.copy(top)
    lower.position.copy(mid).sub(top)
    upper.add(lower)
    boy.add(upper)
    upper.updateMatrixWorld(true)
    const skeleton = new THREE.Skeleton([upper, lower])
    geos.forEach((g, k) => {
      const count = g.attributes.position.count
      const index = new Uint16Array(count * 4)
      const weight = new Float32Array(count * 4)
      for (let v = 0; v < count; v++) {
        const w = smooth(0.38, 0.62, along(V().fromBufferAttribute(g.attributes.position, v))) // blends across the joint, so no seam
        index[v * 4 + 1] = 1
        weight[v * 4] = 1 - w
        weight[v * 4 + 1] = w
      }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4))
      g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
      const skinned = new THREE.SkinnedMesh(g, meshes[k].material)
      skinned.frustumCulled = false
      boy.add(skinned)
      skinned.bind(skeleton)
      meshes[k].removeFromParent()
    })
    for (const o of [end, ...carried.map(find)]) o && lower.attach(o)
    const d1 = mid.clone().sub(top)
    const d2 = tip.clone().sub(mid)
    const q1 = new THREE.Quaternion()
    const q2 = new THREE.Quaternion()
    return {
      upper, lower, end, top, tip: tip.clone().sub(mid), len1: d1.length(), len2: d2.length(), world: new THREE.Quaternion(),
      // point the upper and lower halves along two directions; null keeps the sculpted pose
      aim(a, b) {
        if (!a) return (upper.quaternion.identity(), lower.quaternion.identity(), this.world.identity())
        q1.setFromUnitVectors(d1.clone().normalize(), a.clone().normalize())
        q2.setFromUnitVectors(d2.clone().normalize().applyQuaternion(q1), b.clone().normalize())
        upper.quaternion.copy(q1)
        this.world.copy(q2).multiply(q1)
        lower.quaternion.copy(q1).invert().multiply(this.world)
      },
    }
  }

  const tablet = find(/tablet/i) // looked up before the limbs take their parts out of the model tree
  const legs = [limb(/right.leg/i, /right.sneaker/i), limb(/left.leg/i, /left.sneaker/i)]
  // sneakers sit exactly under the ankles; the shorter leg's sneaker is lowered so both soles reach the floor
  const ankleY = leg => leg.top.y - leg.len1 - leg.len2
  const floor = Math.min(...legs.filter(Boolean).map(ankleY))
  for (const leg of legs) leg?.end.position.copy(leg.tip).setY(leg.tip.y - (ankleY(leg) - floor))
  const rightArm = limb(/right.sleeve/i, /right.hand/i)
  const leftArm = limb(/left.sleeve/i, /left.hand/i, /tablet/i)
  const headPart = find(/^head/i)
  const head = new THREE.Group()
  if (headPart) {
    headPart.getWorldPosition(head.position)
    head.position.y -= 0.2 // turn about the neck
    boy.add(head)
    head.updateMatrixWorld(true)
    head.attach(headPart)
  }
  if (legs.includes(null) || !rightArm || !leftArm) throw new Error('this model does not have the expected named parts')
  const hipY = legs[0].top.y
  const footH = 0.1 // ankle to sole
  const shoe = new THREE.Quaternion()
  const euler = new THREE.Euler()
  const fit = (legs[0].len2 + footH - 0.02) / 0.355 // chair sized so his feet reach the floor
  const seatY = 0.355 * fit + 0.08 // hip height when seated
  const mix = (a, b, t) => a + (b - a) * t
  const dir = (a, side = 0) => V(side, -Math.cos(a), Math.sin(a)) // a = angle forward from straight down

  let phase = 0
  let sit = 0
  let wave = 0
  return {
    root: holder,
    update({ dt, now, moving, speed, busy, waving, idle, sitting, yaw }) {
      sit += ((sitting ? 1 : 0) - sit) * Math.min(1, dt * 6)
      wave += ((waving ? 1 : 0) - wave) * Math.min(1, dt * 8)
      phase += moving ? dt * 6 * speed : 0
      const stand = 1 - sit
      let reach = 0 // how far below the hips the lower foot is
      legs.forEach((leg, i) => {
        const p = phase + i * Math.PI
        const step = moving ? Math.sin(p) : 0 // + this leg is forward
        const fold = moving ? 0.08 + Math.max(0, Math.cos(p)) * 0.95 : 0 // knee folds on the forward swing
        const thigh = mix(step * 0.5, 1.45, sit)
        const shin = mix(step * 0.5 - fold, 0.08, sit)
        leg.aim(dir(thigh, (i ? 1 : -1) * 0.04), dir(shin))
        reach = Math.max(reach, leg.len1 * Math.cos(thigh) + leg.len2 * Math.cos(shin))
        // sneaker: flat on the ground, toes down as the leg trails, up at heel strike, turned out a little
        shoe.setFromEuler(euler.set(-shin * 0.7 * stand, (i ? 1 : -1) * 0.2, 0))
        leg.end.quaternion.copy(leg.world).invert().multiply(shoe)
      })
      const swing = moving ? Math.sin(phase) : 0
      const tap = i => Math.sin(now / 70 + i * 2.1) * 0.12 * sit
      // right arm: swings against the right leg, types when seated, waves when greeting
      const r1 = dir(mix(-swing * 0.55, 0.45, sit), -0.14).lerp(V(-0.95, 0.05, 0.3), wave)
      const r2 = dir(mix(-swing * 0.55 + 0.35, 1.35, sit), mix(-0.1, 0.12, sit)).add(V(0, tap(0), 0)).lerp(V(-0.45 + Math.sin(now / 130) * 0.45, 1, 0.3), wave)
      rightArm.aim(r1, r2)
      // left arm: keeps its sculpted tablet-carrying pose until he sits down to type
      if (sit < 0.02) leftArm.aim(null)
      else leftArm.aim(dir(0.45, 0.14), dir(1.35, -0.12).add(V(0, tap(1), 0)))
      if (tablet) tablet.visible = sit < 0.02 // the tablet goes away while he uses the laptop
      boy.position.y = mix(reach + footH - hipY, seatY - hipY, sit) + (busy && !moving ? Math.abs(Math.sin(now / 180)) * 0.04 : 0)
      boy.rotation.z = swing * 0.03 * stand
      boy.rotation.y = swing * 0.06 * stand
      const glance = sitting && now % 9000 < 1200
      head.rotation.set(busy ? -0.12 : sit * (glance ? -0.05 : 0.2), idle ? Math.sin(now / 900) * 0.4 : glance ? 0.5 : -swing * 0.05, busy ? 0.15 : -0.12 * wave)
      holder.rotation.y = yaw
      props.visible = sit > 0.05
      props.scale.setScalar(fit * Math.min(1, sit * 1.4))
    },
  }
}

// An anime avatar in VRM format (what AIRI uses). It has no animations of its own, so the code poses its bones.
function vrmActor(vrm) {
  VRMUtils.rotateVRM0(vrm) // older VRM files face backwards
  const root = vrm.scene
  // he is drawn about 200 pixels tall, so full-size textures only waste memory: shrink them once on load
  const shrunk = new Set()
  root.traverse(o => {
    o.frustumCulled = false
    for (const m of [].concat(o.material ?? [])) {
      for (const t of Object.values(m).concat(Object.values(m.uniforms ?? {}).map(u => u.value))) {
        if (!t?.isTexture || shrunk.has(t) || !(t.image?.width > 512)) continue
        shrunk.add(t)
        const c = document.createElement('canvas')
        c.width = c.height = 512
        c.getContext('2d').drawImage(t.image, 0, 0, 512, 512)
        t.image.close?.()
        t.image = c
        t.needsUpdate = true
      }
    }
  })
  const box = new THREE.Box3().setFromObject(root)
  root.scale.setScalar(1.95 / (box.max.y - box.min.y))
  const holder = new THREE.Group()
  const props = deskProps()
  holder.add(root, props)
  holder.updateMatrixWorld(true)
  const b = Object.fromEntries(
    ['hips', 'spine', 'chest', 'head', 'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm', 'leftHand', 'rightHand', 'leftFoot', 'rightFoot'].map(n => [n, vrm.humanoid.getNormalizedBoneNode(n)]),
  )
  const y = n => b[n].getWorldPosition(new THREE.Vector3()).y
  const drop = y('hips') - y('leftLowerLeg') // how far he lowers to sit with his thighs level
  const fit = (y('leftLowerLeg') - 0.07) / 0.355 // chair sized so the seat meets his thighs

  let phase = 0
  let sit = 0
  let wave = 0 // eased like sit, so his arm rises and falls instead of snapping
  const mix = (a, b, t) => a + (b - a) * t
  let anim // recorded motion from toy/clips, once loaded; until then the hand-written motion below is used
  const pose = new THREE.Quaternion()
  const euler = new THREE.Euler()
  const blend = (bone, x, y, z, t) => bone.quaternion.slerp(pose.setFromEuler(euler.set(x, y, z)), t)
  return {
    root: holder,
    async setClips(files) {
      const loader = new GLTFLoader()
      loader.register(parser => new VRMAnimationLoaderPlugin(parser))
      const mixer = new THREE.AnimationMixer(vrm.scene)
      const acts = { mixer }
      for (const [name, bytes] of Object.entries(files)) {
        if (!bytes) return // a clip is missing: keep the hand-written motion
        const gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
        acts[name] = mixer.clipAction(createVRMAnimationClip(gltf.userData.vrmAnimations[0], vrm))
      }
      acts.wave.setLoop(THREE.LoopOnce)
      acts.wave.clampWhenFinished = true
      this.waveMs = acts.wave.getClip().duration * 1000 - 300
      anim = acts
    },
    update({ dt, now, moving, speed, busy, waving, idle, sitting, yaw }) {
      sit += ((sitting ? 1 : 0) - sit) * Math.min(1, dt * 6)
      wave += ((waving ? 1 : 0) - wave) * Math.min(1, dt * 7)
      if (anim) {
        const next = moving ? anim.walk : waving ? anim.wave : sitting ? anim.sit : anim.idle
        if (next !== anim.now) {
          anim.now?.fadeOut(0.3)
          next.reset().fadeIn(0.3).play()
          anim.now = next
        }
        anim.mixer.update(dt)
        root.position.y = 0 // undo the hand-written sit drop if he was already seated when the clips arrived
        // on top of the recorded motion: typing hands and a look at the screen when seated, hand to chin when thinking
        ;['left', 'right'].forEach((side, i) => {
          const down = i ? -1 : 1
          blend(b[side + 'UpperArm'], 0.55 + Math.sin(now / 70 + i * 2.1) * 0.06, 0, down * 1.35, sit)
          blend(b[side + 'LowerArm'], 0, -down * 1.0, 0, sit)
        })
        const look = sitting && now % 9000 < 1200
        blend(b.head, look ? 0.05 : -0.25, look ? 0.5 : 0, 0, sit)
        if (busy && !waving) {
          blend(b.leftUpperArm, 0.55, 0, 1.2, 1)
          blend(b.leftLowerArm, 0, -2.1, 0, 1)
        }
        vrm.expressionManager?.setValue('blink', now % 4200 < 130 ? 1 : 0)
        vrm.expressionManager?.setValue('happy', waving ? 1 : 0)
        holder.rotation.y = yaw
        props.visible = sit > 0.05
        b.hips.updateWorldMatrix(true, false)
        // the seat follows his hips in the sitting clip; chair and desk are kept from growing too wide
        const hipY = y('hips')
        const fit = (hipY - 0.1) / 0.355
        const grow = Math.min(1, sit * 1.4)
        props.scale.set(Math.min(fit, 1.2) * grow, fit * grow, Math.min(fit, 1.2) * grow)
        props.desk.scale.y = (hipY + 0.2) / (0.6375 * fit) // desk top just above his lap, whatever the seat height
        vrm.update(dt)
        return
      }
      // 4.2 makes one stride cover the ground the window actually moves, so his feet do not slide
      phase += moving ? dt * 4.2 * speed : 0
      const swing = moving ? Math.sin(phase) : 0
      const lift = moving ? Math.cos(phase) : 0
      const stand = 1 - sit
      // signs follow the VRM 0 skeleton, which is built facing away from the camera
      const breath = Math.sin(now / 900)
      const still = !moving && sit < 0.5
      ;['left', 'right'].forEach((side, i) => {
        const dir = i ? -1 : 1
        const down = i ? -1 : 1 // the T-pose arm turns this way to hang at his side
        const step = swing * dir // + this leg is forward
        b[side + 'UpperLeg'].rotation.x = step * 0.38 * stand + (Math.PI / 2) * sit
        // the knee folds while the leg swings forward and straightens before the heel lands
        b[side + 'LowerLeg'].rotation.x = -(moving ? 0.06 + Math.max(0, lift * dir) * 0.8 : 0) * stand - (Math.PI / 2) * sit
        b[side + 'Foot'].rotation.x = step * 0.25 * stand
        const typing = Math.sin(now / 70 + i * 2.1) * 0.07 * sit
        // arms swing against the legs with a soft elbow; forearms come up to the keyboard when seated
        b[side + 'UpperArm'].rotation.set(-step * 0.32 * stand + 0.5 * sit + typing, 0, down * (1.4 + (still ? breath * 0.015 : 0)))
        b[side + 'LowerArm'].rotation.set(0, -down * (0.22 + Math.max(0, -step) * 0.4 * stand + 1.1 * sit), 0)
        b[side + 'Hand'].rotation.set(0, 0, 0)
      })
      if (wave > 0.01) {
        // a friendly wave: elbow out at shoulder height, forearm upright and rocking, hand following a beat behind
        const rock = Math.sin(now / 150)
        b.rightUpperArm.rotation.set(0, 0, mix(b.rightUpperArm.rotation.z, 0.12, wave))
        b.rightLowerArm.rotation.set(0, mix(b.rightLowerArm.rotation.y, 0, wave), (1.45 + rock * 0.28) * wave)
        b.rightHand.rotation.set(0, 0, Math.sin(now / 150 - 0.9) * 0.3 * wave)
      } else if (busy) {
        // thinking: hand up towards his chin
        b.leftUpperArm.rotation.set(0.55, 0, 1.2)
        b.leftLowerArm.rotation.set(0, -2.1, 0)
      }
      // hips and shoulders twist against each other as he walks; he leans in a little, and breathes when still
      b.hips.rotation.set(0, swing * 0.09, moving ? -swing * 0.035 : still ? Math.sin(now / 1700) * 0.025 : 0)
      b.spine.rotation.set(moving ? -0.05 : -0.1 * sit, -swing * 0.15, (moving ? swing * 0.03 : 0) - 0.05 * wave)
      b.chest?.rotation.set(still ? breath * 0.02 : 0, 0, 0)
      const glance = sitting && now % 9000 < 1200
      b.head.rotation.set(busy ? 0.15 : -sit * (glance ? -0.05 : 0.25), idle ? Math.sin(now / 900) * 0.5 : glance ? 0.5 : 0, busy ? 0.18 : still ? Math.sin(now / 1300) * 0.05 - 0.1 * wave : 0)
      vrm.expressionManager?.setValue('blink', now % 4200 < 130 ? 1 : 0)
      vrm.expressionManager?.setValue('happy', waving ? 1 : 0)
      root.position.y = -drop * sit + (moving ? Math.abs(lift) * 0.022 : 0)
      holder.rotation.y = yaw
      props.visible = sit > 0.05
      props.scale.setScalar(fit * Math.min(1, sit * 1.4))
      vrm.update(dt) // moves the real skeleton, hair and clothes
    },
  }
}

let actor = builtInBoy()
scene.add(actor.root)
pip.model().then(bytes => {
  if (!bytes) return
  const loader = new GLTFLoader()
  loader.register(parser => new VRMLoaderPlugin(parser))
  loader.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '', gltf => {
    scene.remove(actor.root)
    actor = gltf.userData.vrm ? vrmActor(gltf.userData.vrm) : gltf.animations.length ? modelActor(gltf) : partsActor(gltf)
    scene.add(actor.root)
    const ready = actor
    pip.clips().then(files => ready.setClips?.(files)).catch(e => console.error('motion clips could not be read, keeping the hand-written motion', e))
  }, e => console.error('the model file could not be read, keeping the built-in boy', e))
})

let state = { mode: 'walk', dir: 1 }
let chatSince = 0
pip.onState(s => {
  if (s.mode === 'chat' && state.mode !== 'chat') chatSince = performance.now()
  state = s
})

let lastDraw = 0
let yaw = 1.1
renderer.setAnimationLoop(() => {
  const now = performance.now()
  const { mode, dir } = state
  const busy = document.body.classList.contains('busy')
  const waving = mode === 'chat' && now - chatSince < (actor.waveMs ?? 2200)
  const moving = mode === 'walk' || mode === 'home'
  const sitting = mode === 'sit'
  const lively = moving || waving || busy
  // draw 30 times a second while he moves, 15 while he types and 8 while he stands still: keeps CPU and battery use low
  if (now - lastDraw < (lively ? 33 : sitting ? 66 : 125)) return
  const dt = Math.min((now - lastDraw) / 1000, 0.15)
  lastDraw = now
  // face the way he walks; turn to face you when talking
  const targetYaw = mode === 'chat' ? 0 : sitting ? dir * 0.75 : dir * (mode === 'idle' ? 0.5 : 1.1)
  yaw += (targetYaw - yaw) * Math.min(1, dt * 8)
  actor.update({
    dt,
    now,
    yaw,
    moving,
    sitting,
    speed: 1,
    idle: mode === 'idle',
    waving,
    busy,
  })
  renderer.render(scene, camera)
})
