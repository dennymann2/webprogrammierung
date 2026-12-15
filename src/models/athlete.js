import * as T from "three";

const vec = (x, y, z) => new T.Vector3(x, y, z);
const up = vec(0,1,0);
const offset = (v,x,y,z) => v.clone().add(vec(x,y,z));

/**
 * Berechnet Knie oder Ellenbogen aus den Endpunkten und den Längen der beiden
 * Gliedmaßenabschnitte. Der Richtungsvektor legt die Beugeseite fest.
 * @param {!T.Vector3} start Schulter oder Hüfte.
 * @param {!T.Vector3} end Hand oder Fußgelenk.
 * @param {!T.Vector3} pole Hilfsvektor, der bei der Projektion verändert wird.
 * @param {number} a Länge des oberen Abschnitts.
 * @param {number} b Länge des unteren Abschnitts.
 * @return {!T.Vector3} Gelenkposition in Modellkoordinaten.
 */
function joint(start, end, pole, a, b) {
  const axis = end.clone().sub(start);
  const d = Math.max(.001, axis.length());
  axis.normalize();
  const along = (a*a - b*b + d*d) / (2*d);
  const height = Math.sqrt(Math.max(0, a*a - along*along));
  const normal = pole.addScaledVector(axis, -axis.dot(pole)).normalize();
  return start.clone().addScaledVector(axis, along).addScaledVector(normal, height);
}

/**
 * Fügt die Figur und die zur Übung gehörenden Geräte in die Szene ein.
 * @param {!T.Scene} scene Zielszene der Übungsansicht.
 * @param {string} name Übungsname aus dem Katalog.
 * @return {function(number, number, number): void} Aktualisiert die Pose für
 *     Drehung und Neigung im Bogenmaß und eine Bewegungsphase zwischen 0 und
 *     1.
 */
export function athlete(scene, name) {
  const body = new T.Group();
  scene.add(body);
  const bench = name === "Bench Press", incline = name === "Incline Dumbbell Press";
  const squat = name === "Squat", row = name === "Barbell Row", press = name === "Overhead Press";
  const deadlift = name === "Deadlift", rdl = name === "Romanian Deadlift";
  const pull = name === "Pull-ups", cable = name === "Lat Pulldown", sled = name === "Leg Press";
  const lateral = name === "Lateral Raise", curl = name === "Barbell Curl";
  const paint = color => new T.MeshStandardMaterial({color, roughness:.54});
  const skin = paint(0xb2b5b8), target = paint(0xff5314), shorts = paint(0x24262b);
  const iron = paint(0x303236), metal = paint(0x898d94);
  const sphere = new T.SphereGeometry(1,24,16);
  const cylinder = new T.CylinderGeometry(1,1,1,40);
  const box = new T.BoxGeometry();
  const meshes = [];
  let index;
  // Alle Posen verwenden dieselben Geometrien und Meshes erneut.
  function part(geometry, mat, position, x,y,z, pitch = 0) {
    if (!meshes[index]) {
      meshes[index] = new T.Mesh(geometry, mat);
      body.add(meshes[index]);
    }
    const mesh = meshes[index++];
    mesh.position.copy(position);
    mesh.scale.set(x,y,z);
    mesh.rotation.set(pitch,0,0);
    return mesh;
  }
  function limb(start,end,r,mat,shape=sphere) {
    const axis = end.clone().sub(start);
    const length = axis.length() * (shape === sphere ? .62 : 1);
    const mesh = part(shape,mat,start.clone().lerp(end,.5),r,length,r);
    mesh.quaternion.setFromUnitVectors(up,axis.normalize());
  }
  function bar(center, width, size) {
    limb(offset(center,-width,0,0),offset(center,width,0,0),.019,metal,cylinder);
    if (!size) return;
    for (const sign of [-1,1]) {
      const outer = offset(center,sign*(width-.115),0,0);
      limb(offset(outer,-.05,0,0),offset(outer,.05,0,0),size,iron,cylinder);
      limb(offset(outer,-.008,0,0),offset(outer,.008,0,0),size+.002,target,cylinder);
    }
  }

  // Neigung und Hüftposition legen die lokalen Achsen für Rumpf und Arme fest.
  function torsoPitch(t) {
    if (bench) return -Math.PI / 2;
    if (incline) return -.92;
    if (row) return 1.14;
    if (squat) return .1 + .53 * t;
    if (deadlift) return 1.04 * t;
    if (rdl) return 1.12 * t;
    if (sled) return -.69;
    return cable ? -.15 : 0;
  }

  function hipPosition(t) {
    let hips = vec(0,.95,0);
    if (squat) hips = vec(0,.95-.45*t,-.19*t);
    if (deadlift) hips = vec(0,.95-.34*t,-.27*t);
    if (rdl || row) hips = vec(0,.95-(row ? .15 : .072*t),-.31*(row ? 1:t));
    if (bench || incline) hips = vec(0,.53,.12);
    if (pull) hips.y = 1.01 + t*.45;
    if (cable || sled) hips.y = .54;
    return hips;
  }

  function drawTorso(hips, pitch, torso) {
    part(sphere,shorts,hips,.176,.128,.14,pitch);
    part(sphere,skin,torso(.22),.153,.226,.113,pitch);
    part(sphere,skin,torso(.421),.218,.204,.14,pitch);
    limb(torso(.51),torso(.68),.077,skin);
    part(sphere,skin,torso(.744,.028),.104,.14,.113,pitch);
    part(sphere,skin,torso(.697,.078),.078,.084,.079,pitch);
    if (bench || incline || cable || sled) {
      part(box,iron,offset(hips,0,-.137,.06),.31,.076,.4);
      part(box,metal,offset(hips,0,-.335,.06),.11,.38,.11);
      if (!cable) part(box,iron,torso(.375,-.18),.31,.91,.067,pitch);
    }
  }

  function drawLeg(s, hips, t) {
    const hip = offset(hips,.091*s,0,0);
    let ankle = vec(.174*s,.10,.015);
    if (bench || incline || cable) ankle.z = .405;
    if (pull) ankle = offset(hip,0,-.76,-.22);
    if (sled) ankle = offset(hip,.07*s,.49-.23*t,.68-.31*t);
    const knee = joint(hip,ankle,vec(s*.16,sled ? 1 : 0,1),.44,.43);
    limb(hip,knee,.107,squat || sled || rdl || deadlift ? target : skin);
    limb(hip,hip.clone().lerp(knee,.42),.119,shorts);
    part(sphere,skin,knee,.074,.075,.077);
    limb(knee,ankle,.068,skin);
    part(sphere,shorts,offset(ankle,0,-.037,.059),.074,.065,.146,sled ? -.58 : 0);
    return { ankle, hip };
  }

  // Der Richtungsvektor bestimmt die Beugeseite des Ellenbogens.
  function armPose(s, shoulder, torso, hip, t) {
    let hand, elbow, pole = vec(.3*s,-1,-.65);
    if (squat) {
      hand = torso(.565,-.132,.39*s);
      pole = vec(.35*s,-1,-.8);
    } else if (bench || incline) {
      hand = offset(shoulder,.134*s,.61-.425*t,.04+.066*t);
      pole = vec(.82*s,-.5,.66);
    } else if (row) {
      hand = offset(shoulder,.096*s,-.627+.42*t,-.044-.21*t);
      pole = vec(.25*s,.4,-1);
    } else if (press) {
      hand = offset(shoulder,.085*s,.048+.58*t,.222-.214*t);
      pole = vec(.52*s,-1,.14);
    } else if (pull || cable) {
      hand = vec(.43*s,pull ? 2.103 : 1.618-.485*t,.2);
      pole = vec(.8*s,-1,-.47);
    } else if (curl) {
      elbow = offset(shoulder,.021*s,-.32,.05);
      hand = offset(elbow,.015*s,-.335*Math.cos(.28+t*2.25),.335*Math.sin(.28+t*2.25));
    } else if (lateral) {
      const angle = .14+t*1.43;
      hand = offset(shoulder,s*.63*Math.sin(angle),-.63*Math.cos(angle),.133);
      pole = vec(0,1,-1);
    } else if (sled) {
      hand = offset(hip,.154*s,-.048,.164);
    } else {
      hand = vec(.253*s,shoulder.y-.651,.18);
    }
    return { hand, elbow: elbow ?? joint(shoulder, hand, pole, .32, .345) };
  }

  function drawArm(s, hip, torso, pitch, t) {
    const chest = bench || incline;
    part(sphere,chest ? target : skin,torso(.445,.093,s*.094),.115,.087,.063,pitch);
    part(sphere,row || pull || cable || deadlift ? target : skin,torso(.377,-.072,s*.124),.079,.156,.058,pitch);
    const shoulder = torso(.501,0,.212*s);
    part(sphere,lateral || press ? target : skin,shoulder,.095,.092,.096,pitch);
    const { hand, elbow } = armPose(s, shoulder, torso, hip, t);
    limb(shoulder,elbow,.069,curl ? target : skin);
    part(sphere,skin,elbow,.053,.053,.053);
    limb(elbow,hand,.055,skin);
    part(sphere,skin,hand,.054,.061,.068);
    if (lateral || incline) bar(hand,.193,.086);
    return vec(0, hand.y, hand.z);
  }

  function drawEquipment(grip) {
    if (!lateral && !incline && !sled) {
      const size = curl ? .127 : .222;
      if (pull || cable) bar(grip, .59, 0);
      else bar(grip, .85, size);
    }
    if (cable) limb(grip, offset(grip,0,2,0), .009, metal, cylinder);
  }

  function viewAngle() {
    if (row || pull || cable) return 2.32;
    if (bench || incline) return 1.12;
    return lateral ? .28 : .81;
  }

  const angle = viewAngle();
  return (yaw, tilt, t) => {
    index = 0;
    const pitch = torsoPitch(t);
    const hips = hipPosition(t);
    const torso = (height,front=0,x=0) => offset(hips,x,Math.cos(pitch)*height-Math.sin(pitch)*front,Math.sin(pitch)*height+Math.cos(pitch)*front);
    drawTorso(hips, pitch, torso);
    let grip;
    for (const side of [-1, 1]) {
      const { ankle, hip } = drawLeg(side, hips, t);
      grip = drawArm(side, hip, torso, pitch, t);
      if (sled && side === 1) part(box,iron,offset(ankle,-ankle.x,.062,.168),.65,.065,.48,.94);
    }
    drawEquipment(grip);
    body.position.y = 0;
    if (bench || incline) body.position.y = .27;
    if (pull) body.position.y = -.18;
    if (sled) body.position.y = .18;
    body.rotation.order = "YXZ";
    body.rotation.set(0, angle + yaw, 0);
    body.rotateOnWorldAxis(vec(1,0,0),tilt);
    // Die Ansicht dreht sich um den Oberkörper, damit die Figur im Bild bleibt.
    body.position.y += 1 - Math.cos(tilt);
    body.position.z = -Math.sin(tilt);
  };
}
