import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { barbell } from "./barbell";
import { athlete } from "./athlete";

/**
 * Leuchtet die Übungsfigur wie in einem Fotostudio aus: Die gefilterte
 * Raumumgebung liefert Reflexionen, das Hauptlicht wirft einen weichen
 * Schatten auf den Boden und ein kühles Gegenlicht zeichnet die Silhouette
 * vor dem dunklen Hintergrund.
 * @param {!T.WebGLRenderer} renderer Renderer der Szene.
 * @param {!T.Scene} scene Zielszene.
 * @return {!T.Texture} Umgebungstextur, die beim Entfernen freizugeben ist.
 */
function studio(renderer, scene) {
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const generator = new T.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = generator.fromScene(room, .04).texture;
  room.dispose();
  generator.dispose();
  scene.environment = environment;
  scene.environmentIntensity = .55;
  scene.add(new T.HemisphereLight(0xe4e9ff, 0x221a14, .45));
  const key = new T.DirectionalLight(0xfff3e6, 2.4);
  key.position.set(-2.2, 5, 3.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {left:-1.8, right:1.8, top:2.6, bottom:-1.2, near:1, far:12});
  key.shadow.radius = 6;
  key.shadow.bias = -.0004;
  key.shadow.normalBias = .02;
  const rim = new T.DirectionalLight(0xcfe0ff, 3.2);
  rim.position.set(2.4, 3, -4);
  const fill = new T.DirectionalLight(0xffffff, .55);
  fill.position.set(3, .8, 2.5);
  scene.add(key, rim, fill);
  return environment;
}

/**
 * Misst den Raum, den Figur und Geräte in der Ausgangsansicht über die ganze
 * Bewegung einnehmen. Böden und Kontaktschatten werfen keinen Schatten und
 * zählen nicht mit.
 * @param {!T.Scene} scene Szene mit der Übungsfigur.
 * @param {function(number, number, number): void} pose Posenfunktion.
 * @return {{center:number, height:number, width:number, front:number}}
 *     Mittlere Höhe, Gesamthöhe, größter seitlicher Abstand von der
 *     Drehachse und vorderste Tiefe.
 */
function extent(scene, pose) {
  const box = new T.Box3();
  for (const phase of [0, .25, .5, .75, 1]) {
    pose(0, 0, phase);
    scene.updateMatrixWorld(true);
    scene.traverse(node => {
      if (node.isMesh && node.castShadow) box.expandByObject(node, true);
    });
  }
  return {
    center:(box.min.y + box.max.y) / 2, height:box.max.y - box.min.y,
    width:Math.max(-box.min.x, box.max.x), front:box.max.z,
  };
}

/**
 * Erzeugt eine WebGL-Szene für ein Canvas. Nach einer Größenänderung muss
 * der Aufrufer vor dem Zeichnen die Kamera anpassen. Beim Entfernen der
 * Ansicht gibt die Methode dispose die Grafikressourcen frei.
 * @param {!HTMLCanvasElement} canvas Zeichenfläche der Modellansicht.
 * @param {!WebGL2RenderingContext} context WebGL-Kontext der Zeichenfläche.
 * @param {string=} exercise Übungsname für die Figur. Ohne Namen erscheint die
 *     Hantel.
 * @return {{draw:function(number, number, number), resize:function(),
 *     dispose:function()}} Zeichenfunktion für Drehung und Neigung im
 *     Bogenmaß sowie Bewegungsphase von 0 bis 1, Größenanpassung und Freigabe.
 */
export function mount(canvas, context, exercise) {
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(31, 1, .05, 30);
  let environment;
  if (exercise) {
    environment = studio(renderer, scene);
  } else {
    scene.add(new T.HemisphereLight(0xffffff, 0x747682, .72));
    for (const [x, y, z, power] of [[-3,5,2,2.4], [1,3,-3,4], [3,-1,2,1.1]]) {
      const source = new T.DirectionalLight(0xffffff, power);
      source.position.set(x, y, z);
      scene.add(source);
    }
  }
  const pose = exercise ? athlete(scene, exercise) : barbell(scene);
  const bounds = exercise ? extent(scene, pose) : null;
  const draw = (yaw, tilt, phase) => {
    pose(yaw, tilt, phase);
    renderer.render(scene, camera);
  };
  function resize() {
    const {clientWidth:w,clientHeight:h} = canvas;
    if (!w || !h) return;
    renderer.setSize(w,h,false);
    camera.aspect = w/h;
    if (bounds) {
      // Abstand, bei dem Höhe und Breite mit etwas Rand ins Bild passen.
      const tan = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
      const distance = 1.14 * Math.max(bounds.height / 2 / tan, bounds.width / (tan * camera.aspect)) + bounds.front;
      camera.position.set(0, bounds.center, distance);
      camera.lookAt(0, bounds.center, 0);
    } else {
      camera.position.set(-.2, 0, Math.max(4.35, 5.1 / camera.aspect));
    }
    camera.updateProjectionMatrix();
  }
  function dispose() {
    scene.traverse(node => {
      node.geometry?.dispose();
      node.material?.map?.dispose();
      node.material?.alphaMap?.dispose();
      node.material?.envMap?.dispose();
      node.material?.dispose();
      node.shadow?.dispose();
    });
    environment?.dispose();
    renderer.dispose();
  }
  return {draw,resize,dispose};
}
