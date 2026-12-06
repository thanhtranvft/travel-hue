import * as THREE from "three";
class CombatFx {
  constructor(scene) {
    this.root = new THREE.Group();
    this.root.name = "combat-fx";
    scene.add(this.root);
    this.items = [];
    this.geometry = new THREE.RingGeometry(0.35, 0.5, 20);
    const ghostBody = new THREE.CapsuleGeometry(0.13, 0.32, 3, 6), ghostHead = new THREE.SphereGeometry(0.16, 8, 6);
    for (let i = 0; i < 12; i++) {
      const material = new THREE.MeshBasicMaterial({ color: "#ffe39c", transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(this.geometry, material);
      ring.rotation.x = -Math.PI / 2;
      const group = new THREE.Group();
      group.add(ring);
      group.visible = false;
      this.root.add(group);
      const ghost = new THREE.Group(), ghostMaterial = new THREE.MeshBasicMaterial({ color: "#9fe9ef", transparent: true, opacity: 0.25, depthWrite: false });
      const body = new THREE.Mesh(ghostBody, ghostMaterial), head = new THREE.Mesh(ghostHead, ghostMaterial);
      body.position.y = 0.43;
      head.position.y = 0.84;
      ghost.add(body, head);
      group.add(ghost);
      const impact=new THREE.Group();
      const sparkGeometry=new THREE.BoxGeometry(.34,.035,.035);
      for(let n=0;n<8;n++){const spark=new THREE.Mesh(sparkGeometry,material);spark.rotation.z=n*Math.PI/4;spark.position.set(Math.cos(n*Math.PI/4)*.16,Math.sin(n*Math.PI/4)*.16,0);impact.add(spark);}
      group.add(impact);impact.visible=false;
      const streak=new THREE.Mesh(new THREE.CylinderGeometry(.025,.065,1,6),material);streak.rotation.x=Math.PI/2;group.add(streak);streak.visible=false;
      this.items.push({ group, ring, ghost, ghostMaterial,impact,streak,life: 0,duration:.85,text: null });
    }
    this.index = 0;
  }
  show(text, position, color = "#ffe39c") {
    const item = this.items[this.index++ % this.items.length];
    if (item.text) {
      item.text.material.map?.dispose();
      item.text.material.dispose();
      item.text.removeFromParent();
    }
    item.text = null;
    item.life = 0.85;
    item.duration=.85;item.ring.visible=true;item.impact.visible=false;item.streak.visible=false;item.group.rotation.y=0;
    item.group.visible = true;
    item.ghost.visible = !text;
    item.group.position.set(position.x, position.y || 0, position.z);
    item.ring.material.color.set(color);
    if (text && typeof document !== "undefined") {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 96;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.font = "bold 42px sans-serif";
        ctx.textAlign = "center";
        ctx.lineWidth = 7;
        ctx.strokeStyle = "#17272a";
        ctx.fillStyle = color;
        ctx.strokeText(text, 256, 60);
        ctx.fillText(text, 256, 60);
        const texture = new THREE.CanvasTexture(canvas);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false }));
        sprite.scale.set(2.6, 0.49, 1);
        sprite.position.y = 1.4;
        item.group.add(sprite);
        item.text = sprite;
      }
    }
  }
  impact(point,isCrit=false){
    this.show(' ',point,isCrit?'#ffcc5f':'#fff4bd');
    const item=this.items[(this.index-1)%this.items.length];
    item.ring.visible=false;item.impact.visible=true;item.life=item.duration=.4;
    item.impact.scale.setScalar(isCrit?1.3:1);
  }
  punch(point,heading,range){
    this.show(' ',{x:point.x,y:point.y+.75,z:point.z},'#f7edc9');
    const item=this.items[(this.index-1)%this.items.length];
    item.ring.visible=false;item.streak.visible=true;item.group.rotation.y=heading;item.streak.scale.y=range;
    item.streak.position.z=range/2;item.life=item.duration=.22;
  }
  update(dt, position) {
    for (const i of this.items) {
      if (i.life <= 0) continue;
      i.life -= dt;
      i.group.visible = i.life > 0 && Math.hypot(i.group.position.x - position.x, i.group.position.z - position.z) < 100;
      const p = 1 - Math.max(0, i.life) / i.duration;
      i.ring.scale.setScalar(1 + p);
      i.ring.material.opacity = 1 - p;
      i.ghostMaterial.opacity = 0.22 * (1 - p);
      if(i.impact.visible)i.impact.scale.setScalar(.6+p*.9);
      if (i.text) {
        i.text.position.y = 1.4 + p * 0.9;
        i.text.material.opacity = 1 - p;
      }
    }
  }
  clear() {
    for (const i of this.items) {
      i.life = 0;
      i.group.visible = false;
    }
  }
}
export {
  CombatFx
};
