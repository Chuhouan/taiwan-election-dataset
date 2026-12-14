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
  let eyes = [], pointer = null, rays = null, target = null;
  const supportsMask = CSS.supports("mask-image", "radial-gradient(black, transparent)");
  const enabled = () => supportsMask && desktop.matches && fine.matches && !reduced.matches;
  const percent = (n, total) => 100*n/total+"%";

  function reset() {
    pointer=null;
    rays?.remove();
    rays=target=null;
    for (const {mask} of eyes) mask.remove();
    eyes=[];
  }
  function prepare() {
    const model = geometry[root.dataset.photo];
    if (!model) return;
    const [width,height,...pair] = model;
    const svg = tag => document.createElementNS("http://www.w3.org/2000/svg",tag);
    rays = svg("svg");
    rays.classList.add("cover-gaze-rays");
    rays.setAttribute("aria-hidden","true");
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
      const ray = svg("line");
      rays.append(ray);
      return {mask,layer,ray,tilt,u:cx/width,v:cy/height,dx:travelX/width,dy:travelY/height,x:0,y:0};
    });
    target = svg("circle");
    target.setAttribute("r","4");
    rays.append(target);
    root.append(rays);
  }
  function aim(event) {
    if (!enabled() || event.pointerType!=="mouse") return release();
    if (!eyes.length) prepare();
    if (eyes.length) pointer = {x:event.clientX,y:event.clientY};
  }
  function release() {
    pointer=null;
    rays?.setAttribute("visibility","hidden");
    if (!enabled()) reset();
  }
  function step(dt) {
    if (!eyes.length) return false;
    const face = person.getBoundingClientRect();
    const cover = root.getBoundingClientRect();
    let moving = false;
    if (pointer) {
      rays.removeAttribute("visibility");
      target.setAttribute("cx",pointer.x-cover.left);
      target.setAttribute("cy",pointer.y-cover.top);
    }
    for (const eye of eyes) {
      const originX = face.left+face.width*eye.u;
      const originY = face.top+face.height*eye.v;
      const deltaX = pointer ? pointer.x-originX : 0;
      const deltaY = pointer ? pointer.y-originY : 0;
      // Preserve convergence at close range and keep travel responsive
      // across the whole cover without leaving the eyelid mask.
      const horizontal = deltaX/(face.width*eye.dx);
      const vertical = deltaY/(face.height*eye.dy);
      const distance = Math.hypot(horizontal,vertical,.27*face.height/(face.width*eye.dx));
      const wantedX = horizontal/distance;
      const wantedY = vertical/distance;
      const settled = Math.abs(wantedX-eye.x)+Math.abs(wantedY-eye.y)<.001;
      const blend = settled ? 1 : 1-Math.exp(-dt/(pointer ? 24 : 70));
      eye.x+=(wantedX-eye.x)*blend;
      eye.y+=(wantedY-eye.y)*blend;
      eye.mask.style.opacity = Math.min(1,Math.hypot(eye.x,eye.y)*4);
      eye.layer.style.transform = "rotate("+(-eye.tilt)+"deg) translate3d("+(eye.x*eye.dx*100)+"%,"+(eye.y*eye.dy*100)+"%,0)";
      if (pointer) {
        eye.ray.setAttribute("x1",originX+eye.x*eye.dx*face.width-cover.left);
        eye.ray.setAttribute("y1",originY+eye.y*eye.dy*face.height-cover.top);
        eye.ray.setAttribute("x2",pointer.x-cover.left);
        eye.ray.setAttribute("y2",pointer.y-cover.top);
        eye.ray.setAttribute("opacity",Math.min(.75,Math.hypot(deltaX,deltaY)/65));
      }
      moving ||= !settled;
    }
    if (!pointer && !moving) reset();
    return moving || (pointer && person.getAnimations().some(animation=>animation.playState==="running"));
  }
  fine.addEventListener("change",reset);
  return {aim,release,step,reset};
}
