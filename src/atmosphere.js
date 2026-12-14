import * as THREE from 'three';

const TAU=Math.PI*2;
const glider = [
  [-159,-133.56,18,true,4.2], [58,-194.89,14,true,-3.6], [114,-92.67,17,false,4.7], [-10,-113.11,12,false,-3.2]
];
const seaY=-21.79;

export function createAtmosphere(land) {
  const river=land.getObjectByName('长江');
  const waterTime={value:0}, glint={value:.82};
  // World-space waves are stable under orbit; view-space normal lights each wave on all devices.
  river.material.onBeforeCompile=(p)=>{
    p.uniforms.riverTime=waterTime; p.uniforms.glint=glint;
    p.vertexShader='varying vec2 riverXY;\n'+p.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n riverXY=(modelMatrix*vec4(position,1.)).xz;');
    p.fragmentShader='varying vec2 riverXY; uniform float riverTime,glint;\n'+p.fragmentShader;
    p.fragmentShader=p.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec2 wp = riverXY;
      float longWave = sin(wp.x*.19 + wp.y*.41 + riverTime*.94 + sin(wp.y*.12)*1.4);
      float crossWave = cos(wp.x*.39 - wp.y*.80 + riverTime*1.38 + sin(wp.x*.16)*1.1);
      float riffle = sin(wp.y*2.61 + wp.x*.34 + riverTime*2.5);
      vec3 waveNormal = normalize(vec3(longWave*.068 + crossWave*.029, 1., riffle*.067 + crossWave*.037));
      normal = normalize((viewMatrix*vec4(waveNormal,0.)).xyz);
      float fleck = pow(.5+.5*sin(longWave*2.7+wp.y*1.63+riffle*.62),19.);
      diffuseColor.rgb *= .86+.12*longWave+.11*crossWave;
      float gleam = pow(max(0.,dot(normal,normalize(vec3(-.36,.53,.76)))),8.);
      diffuseColor.rgb += (fleck*.045*vec3(.70,.93,1.)+gleam*vec3(.14,.15,.11))*glint;
    `);
  };
  river.material.customProgramCacheKey=()=> 'hhl-river-2026-12-14';
  river.material.needsUpdate=true;

  const world=new THREE.Group();
  const box=new THREE.BoxGeometry(1,1,1);
  const coat=new THREE.MeshStandardMaterial({roughness:.78});
  const pose=new THREE.Object3D();
  function ferry(len,sail) {
    const g=new THREE.Group();
    const rows=[
      [0,.30,0,len,.83,len*.206,0x22474c], [0,.82,0,len*.91,.23,len*.225,0x824330],
      [-len*.14,1.42,0,len*.51,.98,len*.18,0xf1d59d], [-len*.14,1.98,0,len*.58,.22,len*.21,0x4e2d29],
      [len*.43,.2,0,len*.17,.59,len*.148,0x294a4b]
    ];
    for (const sign of [-1,1]) for(let i=0;i<4;i++)
      rows.push([len*(-.32+i*.095),1.5,len*.094*sign,len*.074,.34,.055,0x295f68]);
    if(sail){
      rows.push([len*.14,4.48,0,.125,8.1,.11,0x614533]);
      for(let i=0;i<6;i++) {
        const w=(4.5-i*.48)*len/17;
        rows.push([len*.14-w*.44,2.72+i*.91,.06,w,.915,.074,i%2?0xf6cf88:0xd99b56]);
      }
    }
    const s=new THREE.InstancedMesh(box,coat,rows.length);
    rows.forEach(([x,y,z,w,h,d,c],i)=>{
      pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(0,0,0);pose.updateMatrix();
      s.setMatrixAt(i,pose.matrix);s.setColorAt(i,new THREE.Color(c));
    });
    s.computeBoundingSphere();g.add(s);
    const wakes=[];
    for(const side of [-1,1]) {
      const wake=new THREE.Mesh(new THREE.PlaneGeometry(len*2.9,.54),new THREE.ShaderMaterial({
        side:THREE.DoubleSide,transparent:true,depthWrite:false,
        uniforms:{riverTime:waterTime},
        vertexShader:'varying vec2 cell; void main(){cell=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:`varying vec2 cell;uniform float riverTime;void main(){
          float t=cell.x;
          float fade=sin(t*3.14159)*(1.-smoothstep(.24,.5,abs(cell.y-.5)));
          float dots=.36+.64*pow(.5+.5*sin(t*51.+riverTime*2.),2.);
          gl_FragColor=vec4(.75,.91,.86,.57*dots*fade);
          #include <colorspace_fragment>
        }`,
      }));
      wake.rotation.set(-Math.PI/2,0,side*.103);wake.position.set(-len*1.87,.065,side*len*.248);
      wake.renderOrder=2;g.add(wake);wakes.push(wake);
    }
    return {g,wakes};
  }
  const ships=glider.map(([x,z,len,sail,v])=>{
    const {g,wakes}=ferry(len,sail);world.add(g);
    return {g,wakes,x,z,v};
  });
  const fogTime={value:0},fogTint={value:new THREE.Color('#bdcad0')},fogAmount={value:.40};
  for(let i=0;i<3;i++){
    const plane=new THREE.Mesh(new THREE.PlaneGeometry(790,66),new THREE.ShaderMaterial({
      side:THREE.DoubleSide,transparent:true,depthWrite:false,
      uniforms:{t:fogTime,tint:fogTint,amount:fogAmount,bias:{value:i*2.581}},
      vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 vUv;uniform float t,amount,bias;uniform vec3 tint;
        void main(){
          float d=abs(vUv.y-.5);
          float f=(1.-smoothstep(.05,.50,d))*smoothstep(0.,.20,vUv.x)*(1.-smoothstep(.86,1.,vUv.x));
          float u=vUv.x*18.+t*.042+bias;
          float soft=smoothstep(-.59,1.23,sin(u*1.53)+.60*cos(u*3.4+vUv.y*9.7)+.34*sin(u*7.6-vUv.y*16.));
          gl_FragColor=vec4(tint,f*soft*amount*.25);
          #include <colorspace_fragment>
        }`,
    }));
    plane.rotation.x=-Math.PI*.39;
    plane.position.set(-60,-18+i*2.3,-115-i*44);plane.renderOrder=4+i;
    world.add(plane);
  }
  const leafMat=new THREE.MeshBasicMaterial({color:0xdfa342,side:THREE.DoubleSide,transparent:true,opacity:.83});
  const leaf=new THREE.BufferGeometry();
  leaf.setAttribute('position',new THREE.Float32BufferAttribute([-.14,0,0,0,.06,.16,.13,0,0,-.14,0,0,.13,0,0,0,.045,-.18],3));
  const leaves=new THREE.InstancedMesh(leaf,leafMat,114);leaves.frustumCulled=false;
  world.add(leaves);

  function update(t,motion) {
    const clock=motion?t:0;
    waterTime.value=fogTime.value=clock;
    for(const [i,{g,wakes,x,z,v}] of ships.entries()){
      let xx=x+v*clock;xx=((xx+460)%750+750)%750-460;
      const wave=clock*.9+i*1.7;
      g.position.set(xx,seaY+Math.sin(wave)*.04,z+Math.sin(wave*.21)*2.0);
      g.rotation.set(0,v<0?Math.PI:0,0);
      wakes.forEach((w,k)=>{w.rotation.z=(k*2-1)*(.103+.016*Math.sin(wave));});
    }
    for(let i=0;i<leaves.count;i++){
      const a=(i*.618034)%1, b=(i*.414214)%1,c=(i*.73205)%1;
      const x=((a*89+clock*(1.2+b*.72))%89)-44.5;
      const z=28+b*37+2.3*Math.sin(clock*.28+i);
      const y=-4+((c*15+clock*(.54+a*.26))%15);
      pose.position.set(x,y,z);
      pose.rotation.set(i+clock*(.67+b),a*TAU+clock*.44,b*TAU+clock*.74);
      pose.scale.setScalar(.51+a*.81);pose.updateMatrix();leaves.setMatrixAt(i,pose.matrix);
    }
    leaves.instanceMatrix.needsUpdate=true;
  }
  function light(c){fogTint.value.set(c.fog);fogAmount.value=.26+.13*(1.7-c.fill+0.75);glint.value=c.intensity*.36;}
  update(0,false);
  return {group:world,update,light};
}
