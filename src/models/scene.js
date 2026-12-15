import * as T from "three";
import { barbell } from "./barbell";
import { athlete } from "./athlete";

/**
 * Erzeugt eine WebGL-Szene für ein Canvas. Nach einer Größenänderung muss
 * der Aufrufer vor dem Zeichnen die Kamera anpassen. Beim Entfernen der
 * Ansicht gibt die Methode dispose die Grafikressourcen frei.
 * @param {!HTMLCanvasElement} canvas Zeichenfläche der Modellansicht.
 * @param {string=} exercise Übungsname für die Figur. Ohne Namen erscheint die
 *     Hantel.
 * @return {{draw:function(number, number, number), resize:function(),
 *     dispose:function()}} Zeichenfunktion für Drehung und Neigung im
 *     Bogenmaß sowie Bewegungsphase von 0 bis 1, Größenanpassung und Freigabe.
 */
export function mount(canvas, exercise) {
  // Ohne WebGL 2 zeigt Model das Standbild. Erst mit einem gültigen Kontext
  // darf Three.js die Shader und Texturen für diese Ansicht anlegen.
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!context) throw new Error("WebGL 2 ist nicht verfügbar.");
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(31, 1, .05, 30);
  scene.add(new T.HemisphereLight(0xffffff, 0x747682, .72));
  function light(x,y,z,power) {
    const source = new T.DirectionalLight(0xffffff, power);
    source.position.set(x,y,z);
    scene.add(source);
  }
  light(-3,5,2,2.4);
  light(1,3,-3,4);
  light(3,-1,2,1.1);
  const pose = exercise ? athlete(scene, exercise) : barbell(scene);
  const draw = (yaw, tilt, phase) => {
    pose(yaw, tilt, phase);
    renderer.render(scene, camera);
  };
  function resize() {
    const {clientWidth:w,clientHeight:h} = canvas;
    if (!w || !h) return;
    renderer.setSize(w,h,false);
    camera.aspect = w/h;
    camera.position.set(exercise ? 0 : -.2, exercise ? .98 : 0, exercise ? Math.max(4.95,3.6 / camera.aspect) : Math.max(4.35, 5.1 / camera.aspect));
    camera.updateProjectionMatrix();
  }
  function dispose() {
    scene.traverse(node => {
      node.geometry?.dispose();
      node.material?.map?.dispose();
      node.material?.envMap?.dispose();
      node.material?.dispose();
    });
    renderer.dispose();
  }
  return {draw,resize,dispose};
}
