import * as T from "three";

// Radien und Tiefen orientieren sich an einer Scheibe mit 450 mm Durchmesser.
function texture(size, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d"), size);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function face() {
  return texture(1024, (ctx, size) => {
    const pixels = ctx.createImageData(size, size);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const gray = 36 + Math.random() * 37;
      pixels.data.set([gray, gray + 1, gray + 2, 255], i);
    }
    ctx.putImageData(pixels, 0, 0);
    ctx.translate(512, 512);
    function curve(text, offset, arc, fontSize) {
      ctx.save();
      ctx.rotate(offset - arc / 2);
      ctx.font = '800 ' + fontSize + 'px "Barlow Condensed", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const char of text) {
        ctx.fillStyle = "#111";
        ctx.fillText(char, 2, -365);
        ctx.fillStyle = "#eceae3";
        ctx.fillText(char, 0, -368);
        ctx.rotate(arc / (text.length - 1));
      }
      ctx.restore();
    }
    for (const a of [0, Math.PI]) {
      curve("GAINMASTER", a, 1.59, 91);
      curve("20 KG", a + Math.PI / 2, 0.73, 84);
    }
  });
}

/**
 * Baut die Langhantel der Startseite auf. Beschriftung und Spiegelungen
 * entstehen lokal aus Canvas-Texturen.
 * @param {!T.Scene} scene Zielszene der Hantel.
 * @return {function(number, number): !T.Euler} Setzt die Drehung und Neigung
 *     im Bogenmaß relativ zur Ausgangsansicht.
 */
export function barbell(scene) {
  const group = new T.Group();
  scene.add(group);
  const env = texture(512, ctx => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 512);
    for (const [at, color] of [[0,"#222"],[.24,"#666"],[.28,"#fff"],[.36,"#fff"],[.39,"#222"],[.47,"#080808"],[.5,"#ccc"],[.53,"#333"],[.69,"#fff"],[1,"#111"]]) gradient.addColorStop(at, color);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 512, 512);
  });
  env.mapping = T.EquirectangularReflectionMapping;
  const material = (color, roughness, metalness = 0) => new T.MeshStandardMaterial({color, roughness, metalness});
  const chrome = material(0xd8dbe0, .21, .98);
  chrome.envMap = env;
  const dark = material(0x141516, .46);
  const steel = material(0x606266, .31, .74);
  steel.envMap = env;
  const rubber = material(0x292a2c, .56);
  const orange = material(0xff500a, .43);
  const label = material(0xfafafa, .64);
  label.map = face();

  function add(geo, mat, z) {
    const mesh = new T.Mesh(geo, mat);
    mesh.position.z = z;
    group.add(mesh);
    return mesh;
  }
  function disc(r, length, z, mat, bevel = .006) {
    const points = [[0,-length/2],[r-bevel,-length/2],[r,-length/2+bevel],[r,length/2-bevel],[r-bevel,length/2],[0,length/2]];
    const mesh = add(new T.LatheGeometry(points.map(p => new T.Vector2(...p)), 128), mat, z);
    mesh.rotation.x = Math.PI / 2;
  }
  function ring(r, width, z, mat) {
    add(new T.TorusGeometry(r, width, 10, 128), mat, z);
  }
  disc(.066, 10, -5, chrome);
  disc(.155, .14, -.67, steel);
  for (const [index, z] of [-.49, -.21, .07].entries()) {
    disc(1, .274, z, rubber, .028);
    for (const d of [-.105,.105]) ring(.996, .005, z+d, dark);
    disc(1.002, .033, z, index === 1 ? orange : dark, .003);
  }
  add(new T.CircleGeometry(.916, 128), label, .209);
  ring(.932,.024,.207,rubber);
  ring(.89,.007,.212,dark);
  ring(.864,.009,.213,orange);
  ring(.566,.012,.211,dark);
  disc(.534,.046,.218,dark);
  ring(.502,.013,.242,rubber);
  disc(.36,.056,.226,rubber);
  disc(.271,.067,.236,steel);
  ring(.254,.008,.27,chrome);
  disc(.208,.026,.277,dark);
  disc(.113,1.37,.955,chrome);
  for (let i = 0; i < 4; i++) ring(.112,.002,.318+i*.011,steel);
  disc(.115,.052,1.62,chrome);
  disc(.102,.009,1.646,dark,.002);
  ring(.087,.005,1.652,orange);
  disc(.075,.01,1.652,steel,.002);
  group.rotation.order = "ZXY";
  return (yaw, tilt) => group.rotation.set(.31 + tilt, -.84 + yaw, .24);
}
