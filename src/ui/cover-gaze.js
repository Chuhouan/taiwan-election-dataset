// Each eye is calibrated in the same coordinate space as its portrait mask.
// [iris center x/y, feathered aperture radii, tilt, horizontal/vertical travel].
// Travel is deliberately smaller for narrow eyelids and spectacle reflections.
const geometry = {
  lee:  [506,750, [234,249.5,19,3.2,  4,4.5,.95], [328,256.7,19,3.5, 1,4.6,1.0]],
  chen: [623,737, [305,223.6,17,5.2, -5,4.6,1.6], [388,223.5,17,5.3, 7,4.7,1.6]],
  ma:   [557,750, [254,220.1,23,8.6,  2,6.0,2.6], [361,221.2,22,8.2, 1,5.8,2.5]],
  tsai: [564,676, [281,216.2,19,6.6, -4,4.9,2.0], [370,219.1,19,6.6, 3,5.0,2.0]],
  lai:  [604,750, [305,193.1,16,5.7, -4,4.4,1.9], [385,193.2,16,5.7, 4,4.4,1.9]],
};

export function installGaze(root, desktop, reduced) {
  const person = root.querySelector(".cover-person");
  const fine = matchMedia("(any-pointer: fine)");
  let eyes = [], origin = null;
  let x=0, y=0, tx=0, ty=0;
  const supportsMask = CSS.supports("mask-image", "radial-gradient(black, transparent)");
  const enabled = () => supportsMask && desktop.matches && fine.matches && !reduced.matches;
  const percent = (n, total) => 100*n/total+"%";

  function reset() {
    x=y=tx=ty=0;
    origin=null;
    for (const {mask} of eyes) mask.remove();
    eyes=[];
  }
  function prepare() {
    const model = geometry[root.dataset.photo];
    if (!model) return;
    const [width,height,...pair] = model;
    origin = [(pair[0][0]+pair[1][0])/(2*width),(pair[0][1]+pair[1][1])/(2*height)];
    eyes = pair.map(([cx,cy,rx,ry,tilt,travelX,travelY])=>{
      const mask = document.createElement("span");
      mask.className = "cover-eye";
      const layer = document.createElement("span");
      // Rotate only the aperture. Undo the tilt on its contents so the
      // original pixels register precisely beneath the lids at neutral.
      const center = percent(cx,width)+" "+percent(cy,height);
      mask.style.transformOrigin = layer.style.transformOrigin = center;
      mask.style.transform = "rotate("+tilt+"deg)";
      mask.style.maskImage = "radial-gradient(ellipse "+percent(rx,width)+" "+percent(ry,height)+" at "+center+",black 58%,transparent 100%)";
      mask.append(layer);
      person.append(mask);
      return {mask,layer,tilt,dx:travelX/width,dy:travelY/height};
    });
  }
  function aim(event) {
    if (!enabled() || event.pointerType!=="mouse") return release();
    if (!origin) prepare();
    if (!origin) return;
    const face = person.getBoundingClientRect();
    const dx=event.clientX-face.left-face.width*origin[0];
    const dy=event.clientY-face.top-face.height*origin[1];
    // Soft saturation preserves direction and prevents jumps close to the nose.
    const distance = Math.hypot(dx,dy,face.height*.30);
    tx=dx/distance;
    ty=dy/distance;
  }
  function release() {
    tx=ty=0;
    if (!enabled()) reset();
  }
  function step(dt) {
    if (!eyes.length) return false;
    const rest = tx===0 && ty===0;
    const done = Math.abs(tx-x)+Math.abs(ty-y)<.002;
    if (rest && done) {
      reset();
      return false;
    }
    const k = done ? 1 : 1-Math.exp(-dt/(rest ? 70 : 44));
    x+=(tx-x)*k;
    y+=(ty-y)*k;
    for (const {mask,layer,tilt,dx,dy} of eyes) {
      mask.style.opacity = Math.min(1,Math.hypot(x,y)*4);
      layer.style.transform = "rotate("+(-tilt)+"deg) translate3d("+(x*dx*100)+"%,"+(y*dy*100)+"%,0)";
    }
    return !done;
  }
  fine.addEventListener("change",reset);
  return {aim,release,step,reset};
}
