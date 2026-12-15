import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const vec = (x, y, z) => new T.Vector3(x, y, z);
const up = vec(0,1,0);
const offset = (v,x,y,z) => v.clone().add(vec(x,y,z));
// Dreht einen Vektor um die x-Achse, also in der Bewegungsebene der Figur.
const turn = (v, a) => vec(v.x, v.y*Math.cos(a) - v.z*Math.sin(a), v.y*Math.sin(a) + v.z*Math.cos(a));
const ease = t => t*t*(3 - 2*t);
// Gelenkhöhen nach Drillis und Contini (1966) für eine Körpergröße von
// etwa 1,80 m: Hüfte 0,530·H, Knie 0,285·H, Sprunggelenk 0,039·H plus Sohle.
const ankleHeight = .085;

/**
 * Kopfbewegung beim Schulterdrücken: Der Kopf weicht der Stange zunächst aus
 * und geht nach dem Passieren der Stirn durch das Fenster der Arme nach vorn.
 * @param {number} t Bewegungsphase von 0 bis 1.
 * @return {number} Verschiebung entlang der Blickrichtung.
 */
function headNod(t) {
  if (t < .5) return -.06 * Math.sin(Math.PI * t / .5);
  return .03 * ease((t - .5) / .5);
}

// Beinpresse: Die Fußplatte läuft unter 45 Grad nach oben und vorn und steht
// senkrecht zu ihren Schienen. Die Füße stehen etwas oberhalb der Hüftachse
// auf der Platte. So bleibt das Sprunggelenk zwischen etwa 83 und 105 Grad,
// während das Knie von 160 auf 90 Grad beugt.
const rail = vec(0, Math.SQRT1_2, Math.SQRT1_2);
const plateUp = vec(0, Math.SQRT1_2, -Math.SQRT1_2);
const sledTravel = .278;
// Die Sohle liegt flach auf der Platte, die Zehen zeigen an ihr nach oben.
const sledFoot = -3 * Math.PI / 4;
const sledAnkle = (s, t) => vec(.15*s, .54, 0).addScaledVector(rail, .78 - sledTravel*t).addScaledVector(plateUp, .35);
// Mitte der Plattenoberfläche zwischen den Füßen.
const sledContact = t => sledAnkle(0, t).add(turn(vec(0,-.08,.06), sledFoot));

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
 * Erzeugt einen Gliedmaßenabschnitt der Länge 1 entlang der y-Achse. Der
 * Radius fällt vom Start (1) zum Ende (end) ab, ein Muskelbauch bei peak
 * verdickt den Abschnitt um bulge. Gewölbte Enden verdecken die Übergänge.
 * @param {number} end Radius am Ende relativ zum Startradius.
 * @param {number} bulge Relative Verdickung des Muskelbauchs.
 * @param {number} peak Lage des Muskelbauchs zwischen 0 und 1.
 * @return {!T.LatheGeometry} Drehkörper für skalierte Gliedmaßen.
 */
function taper(end, bulge, peak) {
  const radius = s => (1 + (end - 1) * s) * (1 + bulge * Math.exp(-(((s - peak) / .3) ** 2)));
  const points = [[0,-.5],[.62*radius(0),-.492],[.9*radius(0),-.475]];
  for (let i = 1; i < 16; i++) points.push([radius(i/16), -.46 + .92*i/16]);
  points.push([.9*radius(1),.475],[.62*radius(1),.492],[0,.5]);
  const geometry = new T.LatheGeometry(points.map(([r, y]) => new T.Vector2(r, y)), 28);
  geometry.userData.radius = radius;
  return geometry;
}

/**
 * Quadratische Kurve durch drei Stützwerte: unten (s = 0), beim Passieren
 * der Knie (s = 0,45) und oben (s = 1).
 * @param {number} s Fortschritt von unten nach oben.
 * @param {number} low Wert unten.
 * @param {number} knee Wert beim Passieren der Knie.
 * @param {number} high Wert oben.
 * @return {number} Interpolierter Wert.
 */
function through(s, low, knee, high) {
  const m = .45;
  return low*(s-m)*(s-1)/m + knee*s*(s-1)/(m*(m-1)) + high*s*(s-m)/(1-m);
}

/**
 * Bestimmt die Vorderkante des Beins auf einer Höhe. Schienbein und
 * Oberschenkel werden als Folge von Kreisen mit wachsendem Radius
 * angenähert, damit auch ein fast waagrechter Oberschenkel stimmt.
 * @param {number} y Höhe in Modellkoordinaten.
 * @param {!T.Vector3} hip Hüftgelenk.
 * @param {!T.Vector3} knee Kniegelenk.
 * @param {!T.Vector3} ankle Fußgelenk.
 * @return {number} Größte z-Koordinate der Beinoberfläche auf dieser Höhe.
 */
function legFront(y, hip, knee, ankle) {
  let front = -Infinity;
  for (const [a, b, ra, rb] of [[ankle, knee, .05, .085], [knee, hip, .075, .125]]) {
    for (let i = 0; i <= 12; i++) {
      const u = i / 12, r = ra + (rb - ra) * u, dy = a.y + (b.y - a.y) * u - y;
      if (Math.abs(dy) < r) front = Math.max(front, a.z + (b.z - a.z) * u + Math.sqrt(r*r - dy*dy));
    }
  }
  return front;
}

/**
 * Erzeugt eine Scheibe der Länge 1 und des Radius 1 mit abgeschrägten Kanten
 * für Hantelscheiben und Naben.
 * @return {!T.LatheGeometry} Drehkörper entlang der y-Achse.
 */
function plate() {
  const points = [[0,-.5],[.955,-.5],[1,-.3],[1,.3],[.955,.5],[0,.5]];
  return new T.LatheGeometry(points.map(([r, y]) => new T.Vector2(r, y)), 64);
}

/**
 * Berechnet einen weichen Kontaktschatten ohne Zeichenfläche, damit das
 * Modell auch in Node ohne Browser aufgebaut werden kann.
 * @return {!T.DataTexture} Radial auslaufende Abdunklung.
 */
function contactShadow() {
  const size = 64, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - size/2 + .5, y - size/2 + .5) / (size/2);
      // alphaMap liest den Grünkanal, deshalb tragen alle Kanäle den Wert.
      data.fill(255 * Math.max(0, 1 - d) ** 2.2, (y*size + x) * 4, (y*size + x + 1) * 4);
    }
  }
  const map = new T.DataTexture(data, size, size);
  map.needsUpdate = true;
  return map;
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
  const seated = bench || incline || cable || sled;

  // Die Figur wirkt wie eine satinierte Gliederpuppe. Nur die Hauptmuskeln
  // tragen die Signalfarbe, Stoff und Polster bleiben matt.
  const paint = (color, roughness, extra) => new T.MeshPhysicalMaterial({color, roughness, ...extra});
  const skin = paint(0xc3c6cc, .46, {clearcoat:.35, clearcoatRoughness:.4});
  const target = paint(0xff6028, .42, {clearcoat:.4, clearcoatRoughness:.35, emissive:0xff3d00, emissiveIntensity:.12});
  const shorts = paint(0x1c1e23, .82, {sheen:1, sheenColor:0x6b7180, sheenRoughness:.55});
  const sole = paint(0xd9d6cf, .7);
  const rubber = paint(0x1d1e21, .62, {clearcoat:.2, clearcoatRoughness:.6});
  const chrome = paint(0xe1e4e8, .18, {metalness:1});
  const frame = paint(0x2b2e34, .5, {metalness:.5, clearcoat:.15, clearcoatRoughness:.5});
  const pad = paint(0x15161a, .7, {sheen:.6, sheenColor:0x3a3f4a});
  // Die Namen trennen Körper und Geräte für die Kollisionsprüfung der Tests.
  for (const [mat, label] of [[skin,"body"],[target,"body"],[shorts,"body"],[sole,"body"],
    [rubber,"gear"],[chrome,"gear"],[frame,"gear"],[pad,"gear"]]) mat.name = label;

  const sphere = new T.SphereGeometry(1,36,24);
  const cylinder = new T.CylinderGeometry(1,1,1,40);
  const disc = plate();
  const shapes = {
    thigh: taper(.62,.08,.3), shortsLeg: taper(.92,0,.5), calf: taper(.66,.2,.25),
    upperArm: taper(.82,.12,.55), forearm: taper(.6,.12,.22), neck: taper(.95,0,.5),
  };
  for (const [label, geometry] of Object.entries(shapes)) geometry.name = label;
  // Fußlänge 0,152·H mit Schuh, Fußbreite etwa 10 cm.
  const shoe = new RoundedBoxGeometry(.095,.07,.265,3,.032);
  const outsole = new RoundedBoxGeometry(.1,.018,.272,2,.008);
  const seat = new RoundedBoxGeometry(.31,.08,.42,3,.03);
  const backrest = new RoundedBoxGeometry(.31,.92,.08,3,.03);
  const footplate = new RoundedBoxGeometry(.66,.06,.5,3,.025);
  footplate.name = "footplate";
  outsole.name = "outsole";
  const beam = new RoundedBoxGeometry(1,1,1,2,.12);

  // Weicher Bodenschatten und Kontaktschatten unter der Figur. Beide drehen
  // sich mit der Figur, damit der Boden der Ansicht folgt.
  const footprint = seated ? [1.25,2] : [1.1,.9];
  const floor = new T.Mesh(new T.PlaneGeometry(4,4), new T.ShadowMaterial({opacity:.38, depthWrite:false}));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = .001;
  floor.receiveShadow = true;
  const contact = new T.Mesh(new T.PlaneGeometry(1,1), new T.MeshBasicMaterial({
    color:0x000000, alphaMap:contactShadow(), transparent:true, opacity:.85, depthWrite:false,
  }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(0, .003, seated && !sled ? -.18 : 0);
  contact.scale.set(footprint[0], footprint[1], 1);
  contact.renderOrder = 1;
  body.add(floor, contact);

  const meshes = [];
  let index;
  // Alle Posen verwenden dieselben Geometrien und Meshes erneut.
  function part(geometry, mat, position, x,y,z, pitch = 0, yaw = 0) {
    if (!meshes[index]) {
      meshes[index] = new T.Mesh(geometry, mat);
      meshes[index].castShadow = true;
      body.add(meshes[index]);
    }
    const mesh = meshes[index++];
    mesh.position.copy(position);
    mesh.scale.set(x,y,z);
    mesh.rotation.set(pitch,yaw,0);
    return mesh;
  }
  function limb(start,end,r,mat,shape=cylinder) {
    const axis = end.clone().sub(start);
    const mesh = part(shape,mat,start.clone().lerp(end,.5),r,axis.length(),r);
    mesh.quaternion.setFromUnitVectors(up,axis.normalize());
  }
  function bar(center, width, size, axis = vec(1,0,0)) {
    const at = v => center.clone().addScaledVector(axis, v);
    const along = (x, r, mat, shape, from = x) => limb(at(from),at(x),r,mat,shape);
    if (width < .4) {
      // Kurzhantel mit Griff und zwei Scheibenköpfen.
      along(width,.016,chrome,cylinder,-width);
      for (const sign of [-1,1]) {
        along(sign*width,size,rubber,disc,sign*.07);
        along(sign*.08,size+.003,target,disc,sign*.064);
        along(sign*(width+.006),.03,chrome,disc,sign*(width-.01));
      }
      return;
    }
    along(width,.014,chrome,cylinder,-width);
    if (!size) {
      // Griffstange mit Gummigriffen für Klimmzug und Latzug.
      for (const sign of [-1,1]) along(sign*(width-.04),.021,rubber,cylinder,sign*(width-.27));
      return;
    }
    for (const sign of [-1,1]) {
      along(sign*width,.025,chrome,cylinder,sign*(width-.33));
      along(sign*(width-.33),.04,frame,disc,sign*(width-.35));
      const outer = sign*(width-.13);
      along(outer+.055,size,rubber,disc,outer-.055);
      along(outer+.008,size+.003,target,disc,outer-.008);
      along(outer+.062,.062,chrome,disc,outer-.062);
    }
  }

  // Neigung und Hüftposition legen die lokalen Achsen für Rumpf und Arme fest.
  function torsoPitch(t) {
    if (bench) return -Math.PI / 2;
    if (incline) return -.92;
    // Vorgebeugtes Rudern wie in der Referenz mit etwa 50 Grad Rumpfneigung.
    if (row) return .88;
    // Die Rumpfneigung entsteht vor allem im ersten Teil der Kniebeuge.
    if (squat) return .1 + .62 * (1 - (1 - t)**1.6);
    if (press) return -.06 * (1 - ease(t));
    if (deadlift) return through(1 - t, 1.04, .74, 0);
    if (rdl) return 1.12 * t;
    if (sled) return -.9;
    if (lateral) return .06;
    // Beim Latzug lehnt sich der Rumpf mit dem Zug leicht zurück.
    return cable ? -.12 - .3 * ease(t) : 0;
  }

  function hipPosition(t) {
    let hips = vec(0,.95,0);
    // Hüfte unter Kniehöhe wie in der Referenz (Knie und Hüfte um 55 bis
    // 60 Grad eingeschlossen, Giustino et al. 2024).
    if (squat) hips = vec(0,.95-.49*t,-.22*t);
    if (deadlift) {
      // Zuerst strecken die Beine und die Knie weichen nach hinten, bevor die
      // Stange sie passiert. Danach schiebt die Hüfte nach vorn.
      const s = 1 - t, shin = Math.max(.02, through(s,.33,.05,.04)), thigh = through(s,1.27,.55,.04);
      const knee = vec(0, ankleHeight + .43*Math.cos(shin), .015 + .43*Math.sin(shin));
      hips = vec(0, knee.y + .44*Math.cos(thigh), knee.z - .44*Math.sin(thigh));
    }
    if (rdl || row) hips = vec(0,.95-(row ? .09 : .072*t),-.31*(row ? 1:t));
    if (bench || incline) hips = vec(0,.53,.12);
    // Aus dem Hängen mit gestreckten Armen bis das Kinn über der Stange ist.
    if (pull) hips = vec(0,1.075 + t*.545,-.04);
    if (cable || sled) hips.y = .54;
    return hips;
  }

  function drawTorso(hips, pitch, torso, t) {
    part(sphere,shorts,hips,.168,.13,.132,pitch);
    for (const s of [-1,1]) part(sphere,shorts,torso(-.03,-.05,s*.07),.088,.095,.08,pitch);
    part(sphere,skin,torso(.2),.142,.2,.104,pitch).name = "abdomen";
    part(sphere,skin,torso(.405),.168,.19,.125,pitch).name = "chest";
    for (const s of [-1,1]) {
      part(sphere,bench || incline ? target : skin,torso(.452,.08,s*.076),.088,.075,.05,pitch);
      part(sphere,row || pull || cable || deadlift ? target : skin,torso(.372,-.05,s*.112),.062,.14,.056,pitch);
    }
    part(sphere,row || deadlift ? target : skin,torso(.535,-.03),.12,.06,.07,pitch);
    const nod = press ? headNod(t) : 0;
    limb(torso(.53),torso(.65,nod*.6),.056,skin,shapes.neck);
    part(sphere,skin,torso(.735,.012+nod),.079,.114,.099,pitch);
    // Kinn und Kiefer zeigen die Blickrichtung der sonst glatten Kopfform.
    part(sphere,skin,torso(.683,.056+nod),.062,.055,.058,pitch);
    if (seated) {
      part(seat,pad,offset(hips,0,-.17,.06),1,1,1);
      part(beam,frame,offset(hips,0,-.225,.06),.24,.035,.34);
      part(beam,frame,offset(hips,0,-.36,.06),.08,.34,.08);
      part(beam,frame,offset(hips,0,-.515,.06),.5,.03,.12);
      if (!cable) {
        part(backrest,pad,torso(.375,-.185),1,1,1,pitch);
        const under = torso(.66,-.24);
        limb(under,vec(0,.03,under.z),.026,frame);
        part(beam,frame,vec(0,.015,under.z),.42,.03,.1);
      }
    }
  }

  function anklePosition(s, hip, t) {
    if (sled) return sledAnkle(s, t);
    // Beim Klimmzug hängen die Beine gestreckt und leicht vor dem Körper.
    if (pull) return offset(hip,.03*s,-.865,.06);
    const ankle = vec((squat ? .23 : .174)*s,ankleHeight,.015);
    if (bench || incline || cable) ankle.z = .405;
    return ankle;
  }

  // Die Knie folgen den leicht nach außen zeigenden Zehen.
  function kneePole(s) {
    if (sled) return vec(s*.25,1,-.2);
    return vec(s*(squat ? .35 : .16),0,1);
  }

  function footTilt() {
    if (sled) return sledFoot;
    return pull ? .35 : 0;
  }

  // Beim Stehen zeigen die Zehen leicht nach außen, bei der Kniebeuge mehr.
  function toeOut(s) {
    if (squat) return .38*s;
    if (deadlift || rdl) return .2*s;
    return .12*s;
  }

  function drawLeg(s, hips, t) {
    const hip = offset(hips,.091*s,0,0);
    const ankle = anklePosition(s, hip, t);
    const knee = joint(hip,ankle,kneePole(s),.44,.43);
    limb(hip,knee,.092,squat || sled || rdl || deadlift ? target : skin,shapes.thigh);
    limb(hip,hip.clone().lerp(knee,.4),.106,shorts,shapes.shortsLeg);
    part(sphere,skin,knee,.054,.056,.058);
    limb(knee,ankle,.053,skin,shapes.calf);
    const tilt = footTilt();
    const out = tilt ? 0 : toeOut(s);
    const along = (v) => { const r = turn(v, tilt); return vec(r.x + r.z*Math.sin(out), r.y, r.z*Math.cos(out)); };
    const foot = ankle.clone().add(along(vec(0,-.035,.06)));
    part(shoe,shorts,foot,1,1,1,tilt,out);
    part(outsole,sole,foot.clone().add(along(vec(0,-.036,0))),1,1,1,tilt,out);
    return { ankle, hip, knee };
  }

  // Die Arme hängen von den Schultern. Wo Schienbein, Knie oder Oberschenkel
  // im Weg sind, gleitet die Stange an ihrer Vorderseite entlang.
  function hang(shoulder, x, leg, lean = 0) {
    const reach = z => shoulder.y - Math.sqrt(Math.max(0, .655**2 - (z - shoulder.z)**2));
    let z = shoulder.z + lean;
    for (let i = 0; i < 4; i++) z = Math.max(shoulder.z + lean, legFront(reach(z), leg.hip, leg.knee, leg.ankle) + .032);
    return vec(x, Math.max(.222, reach(z)), z);
  }

  // Der Richtungsvektor bestimmt die Beugeseite des Ellenbogens.
  function armPose(s, shoulder, torso, leg, t) {
    let hand, elbow, pole = vec(.3*s,-1,-.65);
    if (squat) {
      hand = torso(.565,-.132,.39*s);
      pole = vec(.35*s,-1,-.8);
    } else if (bench || incline) {
      // J-Bogen: von über den Schultern zur unteren Brust. Der Weg Richtung
      // Füße entsteht vor allem im unteren Teil.
      // Griff etwa 1,5-fache Schulterbreite. Unten stehen die Unterarme
      // annähernd senkrecht, die Stange liegt auf der unteren Brust.
      hand = offset(shoulder,.19*s,.63-.47*t,.03+.15*t**1.8);
      pole = vec(1*s,-.55,.5);
    } else if (row) {
      // Die Stange startet unter den Schultern, steigt vor den Knien senkrecht
      // und wandert erst darüber zum Bauch.
      const low = hang(shoulder, .31*s, leg), back = t*t*(3 - 2*t);
      const y = low.y + (.85 - low.y)*t;
      const z = Math.max(low.z + (.05 - low.z)*Math.max(0, (back - .2) / .8), legFront(y, leg.hip, leg.knee, leg.ankle) + .032);
      hand = vec(.31*s, y, z);
      pole = vec(.25*s,.4,-1);
    } else if (press) {
      // Oben sind die Arme im Lockout gestreckt, die Stange über dem Mittelfuß.
      hand = offset(shoulder,.07*s,.05+.608*t,.222-.214*t);
      pole = vec(.52*s,-1,.14);
    } else if (pull || cable) {
      hand = pull ? vec(.43*s,2.222,.1) : vec(.43*s,1.618-.5*ease(t),.2-.16*ease(t));
      pole = vec(.8*s,-1,-.47);
    } else if (curl) {
      // Oben wandert der Ellenbogen leicht nach vorn.
      elbow = offset(shoulder,.021*s,-.32+.02*t*t,.05+.035*t*t);
      hand = offset(elbow,.015*s,-.335*Math.cos(.28+t*2.25),.335*Math.sin(.28+t*2.25));
    } else if (lateral) {
      // Bis Schulterhöhe, also etwa 90 Grad Abduktion.
      const angle = .14+t*1.28;
      hand = offset(shoulder,s*.63*Math.sin(angle),-.63*Math.cos(angle),.133);
      pole = vec(0,1,-.15);
    } else if (sled) {
      hand = vec(.331*s,leg.hip.y-.06,leg.hip.z+.12);
    } else {
      hand = hang(shoulder, .32*s, leg, deadlift ? -.02 : 0);
    }
    return { hand, elbow: elbow ?? joint(shoulder, hand, pole, .32, .345) };
  }

  function drawArm(s, leg, torso, pitch, t) {
    // Schulterblätter: Zurückziehen beim Rudern, Absenken beim Ziehen von
    // oben, Anheben in der Endstellung über Kopf und beim Seitheben.
    let lift = 0, back = 0;
    if (row) { back = -.035*t; }
    if (cable) { lift = -.03*ease(t); back = -.02*ease(t); }
    if (pull) { lift = .03 - .055*ease(t); back = -.015*t; }
    if (press) lift = .03*ease(Math.max(0, t - .4) / .6);
    if (lateral) lift = .015*t;
    const shoulder = torso(.505 + lift,back,(.192 - .4*Math.abs(back))*s);
    part(sphere,lateral || press ? target : skin,shoulder,.07,.072,.072,pitch);
    const { hand, elbow } = armPose(s, shoulder, torso, leg, t);
    limb(shoulder,elbow,.052,curl ? target : skin,shapes.upperArm);
    part(sphere,skin,elbow,.04,.04,.04);
    limb(elbow,hand,.046,skin,shapes.forearm);
    part(sphere,skin,hand,.042,.05,.055).name = "hand";
    // Der Griff liegt quer in der Hand, also senkrecht zum Unterarm. Beim
    // Seitheben zeigt er deshalb nach vorn.
    if (lateral) bar(hand,.193,.086,vec(0,0,1));
    if (incline) {
      const forearm = hand.clone().sub(elbow).normalize();
      bar(hand,.193,.086,vec(1,0,0).addScaledVector(forearm, -forearm.x).normalize());
    }
    return vec(0, hand.y, hand.z);
  }

  function drawEquipment(grip, t, leg) {
    if (!lateral && !incline && !sled) {
      if (pull || cable) bar(grip, .62, 0);
      else bar(grip, .85, curl ? .127 : .222);
    }
    if (pull) drawPullFrame(grip);
    if (sled) drawLegPress(t, leg);
    if (cable) drawCableTower(grip, leg);
  }

  // Klimmzuggestell mit zwei Pfosten und Standfüßen.
  function drawPullFrame(grip) {
    for (const s of [-1,1]) {
      limb(vec(s*.7,0,grip.z),vec(s*.7,grip.y+.05,grip.z),.03,frame);
      limb(vec(s*.62,grip.y,grip.z),vec(s*.72,grip.y,grip.z),.03,frame);
      part(beam,frame,vec(s*.7,.015,grip.z),.09,.03,.9);
    }
  }

  // Beinpresse: eine Fußplatte, die auf zwei Schienen gleitet.
  function drawLegPress(t, leg) {
    const plateAt = phase => sledContact(phase).addScaledVector(rail,.03).addScaledVector(plateUp,.04);
    part(footplate,rubber,plateAt(t),1,1,1,Math.PI/4);
    for (const s of [-1,1]) {
      // Die Schienen reichen knapp über den Plattenweg hinaus. Unten trägt
      // sie ein kurzer Pfosten, oben eine schräge Strebe nach hinten.
      const low = offset(plateAt(1.15),s*.28,0,0).addScaledVector(rail,.052);
      const high = offset(plateAt(-.45),s*.28,0,0).addScaledVector(rail,.052);
      limb(low,high,.022,chrome);
      limb(high,vec(s*.28,.03,high.z+.55),.03,frame);
      limb(low,vec(s*.28,.03,low.z),.03,frame);
      // Haltegriffe seitlich am Sitz.
      const handle = vec(.331*s,leg.hip.y-.06,leg.hip.z+.12);
      // Der Griff liegt quer in der Hand und ist außen am Sitzrahmen befestigt.
      limb(offset(handle,-.07*s,0,0),offset(handle,.09*s,0,0),.02,rubber);
      limb(offset(handle,.08*s,0,0),vec(handle.x+.08*s,leg.hip.y-.21,handle.z),.016,frame);
      limb(vec(handle.x+.08*s,leg.hip.y-.21,handle.z),vec(.12*s,leg.hip.y-.21,handle.z),.016,frame);
    }
    const front = plateAt(1.15).addScaledVector(rail,.052).z, back = plateAt(-.45).addScaledVector(rail,.052).z + .55;
    part(beam,frame,vec(0,.015,(front + back) / 2),.64,.03,back - front + .12);
  }

  function drawCableTower(grip, leg) {
    // Knierolle über den Oberschenkeln hält die Hüfte auf dem Sitz.
    const roll = leg.hip.clone().lerp(leg.knee,.78).add(vec(0,.135,0));
    limb(vec(-.27,roll.y,roll.z),vec(.27,roll.y,roll.z),.048,pad);
    for (const s of [-1,1]) limb(vec(s*.28,roll.y,roll.z),vec(s*.28,.03,roll.z),.02,frame);
    // Seilzugturm hinter der Stange.
    const top = vec(0,2.22,grip.z);
    limb(grip,top,.006,chrome);
    part(disc,frame,top,.07,.035,.07).rotation.set(0,0,Math.PI/2);
    limb(offset(top,0,.06,0),vec(0,2.28,-.42),.035,frame);
    limb(vec(0,0,-.42),vec(0,2.3,-.42),.045,frame);
    part(beam,frame,vec(0,.015,-.42),.5,.03,.5);
  }

  function viewAngle() {
    if (row || pull || cable) return 2.32;
    if (bench || incline) return 1.12;
    // Die Beinpresse zeigt sich fast im Profil, damit die Füße auf der Platte
    // sichtbar bleiben.
    if (sled) return 1.31;
    return lateral ? .28 : .81;
  }

  const angle = viewAngle();
  return (yaw, tilt, t) => {
    index = 0;
    const pitch = torsoPitch(t);
    const hips = hipPosition(t);
    const torso = (height,front=0,x=0) => offset(hips,x,Math.cos(pitch)*height-Math.sin(pitch)*front,Math.sin(pitch)*height+Math.cos(pitch)*front);
    drawTorso(hips, pitch, torso, t);
    let grip, lastLeg;
    for (const side of [-1, 1]) {
      const leg = drawLeg(side, hips, t);
      grip = drawArm(side, leg, torso, pitch, t);
      lastLeg = leg;
    }
    drawEquipment(grip, t, lastLeg);
    body.position.set(0,0,0);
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
